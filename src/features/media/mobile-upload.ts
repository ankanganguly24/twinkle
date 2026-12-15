import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { projectStore } from "../projects/project-store";
import { ProjectError } from "../projects/project-service";
import {
  digest,
  checkSecret,
  projectRef,
  reserveUpload,
  uploadSchema,
  verifyReservation,
} from "./media-store";

const sessions = () => projectStore().collection("mobileUploadSessions");
export async function createMobile(uid: string, projectId: string) {
  const db = projectStore();
  const id = randomUUID();
  const secret = randomBytes(32).toString("hex");
  const expiresAt = Date.now() + 600000;
  await db.runTransaction(async (tx) => {
    const limitRef = db.collection("mobileSessionLimits").doc(uid);
    const [project, limit] = await Promise.all([
      tx.get(projectRef(uid, projectId)),
      tx.get(limitRef),
    ]);
    if (!project.exists) throw new ProjectError(404, "Project not found.");
    const now = Date.now();
    const start = limit.get("windowStart") as number | undefined;
    const count =
      start && now - start < 3600000 ? Number(limit.get("count")) : 0;
    if (count >= 30) throw new ProjectError(429, "Pairing limit reached.");
    tx.set(limitRef, { windowStart: count ? start : now, count: count + 1 });
    tx.create(sessions().doc(id), {
      uid,
      projectId,
      secretHash: digest(secret),
      state: "waiting",
      expiresAt,
    });
  });
  return { id, grant: id + "." + secret, expiresAt };
}
export async function mobileStatus(
  uid: string,
  projectId: string,
  id: string,
  cancel: boolean,
) {
  const ref = sessions().doc(id);
  return projectStore().runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    if (!data || data.uid !== uid || data.projectId !== projectId)
      throw new ProjectError(404, "Session not found.");
    if (cancel) {
      const media = data.uploadId
        ? await tx.get(
            projectStore().collection("mediaRecords").doc(data.uploadId),
          )
        : null;
      if (media?.exists && media.get("state") === "reserved")
        tx.update(media.ref, {
          state: "deleting",
          expiresAt: Date.now(),
          nextCleanupAt: Date.now(),
        });
      tx.update(ref, { state: "canceled" });
      return null;
    }
    const media = data.uploadId
      ? await tx.get(
          projectStore().collection("mediaRecords").doc(data.uploadId),
        )
      : null;
    const state = media?.get("state") === "ready" ? "completed" : data.state;
    return {
      id,
      state: data.expiresAt <= Date.now() ? "expired" : state,
      expiresAt: data.expiresAt,
      uploadId: data.uploadId ?? null,
    };
  });
}
export const claimSchema = z.strictObject({
  grant: z.string().max(150),
  file: uploadSchema,
});
async function validateGrant(grant: string) {
  const [id, secret, extra] = grant.split(".");
  if (
    !id ||
    !secret ||
    extra ||
    !/^[a-f0-9-]{36}$/.test(id) ||
    !/^[a-f0-9]{64}$/.test(secret)
  )
    throw new ProjectError(401, "Invalid upload grant.");
  const snapshot = await sessions().doc(id).get();
  const data = snapshot.data();
  if (
    !data ||
    !checkSecret(digest(secret), data.secretHash) ||
    data.expiresAt <= Date.now() ||
    data.state === "canceled"
  )
    throw new ProjectError(401, "Invalid upload grant.");
  return { id, data };
}
export async function claimMobile(
  id: string,
  grant: string,
  file: z.infer<typeof uploadSchema>,
) {
  const session = await validateGrant(grant);
  if (session.id !== id) throw new ProjectError(401, "Invalid upload grant.");
  const upload = await reserveUpload(
    session.data.uid,
    session.data.projectId,
    file,
    "mobile_" + id,
  );
  await projectStore().runTransaction(async (tx) => {
    const ref = sessions().doc(id);
    const snapshot = await tx.get(ref);
    const current = snapshot.data();
    if (
      !current ||
      current.state === "canceled" ||
      current.expiresAt <= Date.now()
    )
      throw new ProjectError(410, "Session expired.");
    if (current.uploadId && current.uploadId !== upload.id)
      throw new ProjectError(409, "Session already claimed.");
    tx.update(ref, { state: "claimed", uploadId: upload.id });
  });
  return {
    upload,
    projectId: session.data.projectId,
    endpoint: "privateMedia",
  };
}
export async function verifyMobile(
  grant: string,
  projectId: string,
  uploadId: string,
  size: number,
  type: string,
) {
  const { data } = await validateGrant(grant);
  if (
    data.state !== "claimed" ||
    data.projectId !== projectId ||
    data.uploadId !== uploadId
  )
    throw new ProjectError(401, "Invalid upload grant.");
  await verifyReservation(data.uid, projectId, uploadId, size, type);
  return data.uid as string;
}
