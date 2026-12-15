import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { projectStore } from "../projects/project-store";
import { ProjectError } from "../projects/project-service";
import {
  mediaRef,
  projectRef,
  quotaRef,
  readMedia,
  assertOwned,
  provider,
  publicMedia,
} from "./media-store";

export async function ownedMedia(uid: string, projectId: string, id: string) {
  const [project, snapshot] = await Promise.all([
    projectRef(uid, projectId).get(),
    mediaRef(id).get(),
  ]);
  if (!project.exists || !snapshot.exists)
    throw new ProjectError(404, "Asset not found.");
  const record = readMedia(snapshot.data());
  assertOwned(record, uid, projectId);
  return record;
}
export async function listMedia(
  uid: string,
  projectId: string,
  after?: string,
) {
  if (!(await projectRef(uid, projectId).get()).exists)
    throw new ProjectError(404, "Project not found.");
  let query = projectStore()
    .collection("mediaRecords")
    .where("uid", "==", uid)
    .where("projectId", "==", projectId)
    .orderBy("__name__")
    .limit(51);
  if (after) query = query.startAfter(after);
  const result = await query.get();
  const docs = result.docs.slice(0, 50);
  return {
    assets: docs.map((doc) => publicMedia(doc.id, readMedia(doc.data()))),
    nextCursor: result.size > 50 ? docs.at(-1)?.id : null,
  };
}

export async function removeMedia(
  id: string,
  uid?: string,
  projectId?: string,
) {
  const db = projectStore();
  const ref = mediaRef(id);
  const record = await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) throw new ProjectError(404, "Asset not found.");
    const data = readMedia(snapshot.data());
    if (uid && projectId) assertOwned(data, uid, projectId);
    if (data.state === "expired") return null;
    tx.update(ref, {
      state: "deleting",
      expiresAt: Math.min(data.expiresAt, Date.now()),
      nextCleanupAt: Date.now(),
    });
    return data;
  });
  if (!record) return true;
  try {
    const result = record.key
      ? await provider().deleteFiles(record.key)
      : await provider().deleteFiles(id, { keyType: "customId" });
    if (!result.success) throw new Error("Deletion failed.");
  } catch {
    await ref.update({ nextCleanupAt: Date.now() + 60000 });
    return false;
  }
  await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return;
    const data = readMedia(snapshot.data());
    if (data.state === "expired") return;
    const [quota, project] = await Promise.all([
      tx.get(quotaRef(data.uid)),
      tx.get(projectRef(data.uid, data.projectId)),
    ]);
    const job = data.jobId
      ? await tx.get(db.collection("mediaJobs").doc(data.jobId))
      : null;
    tx.update(ref, {
      state: "expired",
      key: FieldValue.delete(),
      expiresAt: Date.now(),
    });
    if (quota.exists)
      tx.update(quota.ref, {
        bytes: Math.max(0, Number(quota.get("bytes")) - data.size),
      });
    if (project.exists)
      tx.update(project.ref, {
        mediaCount: Math.max(0, Number(project.get("mediaCount") ?? 0) - 1),
      });
    if (job?.exists && ["queued", "running"].includes(job.get("state")))
      tx.update(job.ref, { state: "canceled", updatedAt: Date.now() });
  });
  return true;
}
