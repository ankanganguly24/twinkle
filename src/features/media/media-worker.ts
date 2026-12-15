import "server-only";
import { mkdtemp, rm } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import { projectStore } from "../projects/project-store";
import { mediaRef, readMedia, provider } from "./media-store";

import { runEditorJob, cleanOutputs } from "../editor/jobs";
import { inspectMediaFile } from "./media-inspection";

export async function runProbe(jobId: string) {
  const db = projectStore();
  const jobRef = db.collection("mediaJobs").doc(jobId);
  const lease = randomUUID();
  const job = await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(jobRef);
    if (!snapshot.exists) return null;
    const data = snapshot.data();
    if (
      !data ||
      !(
        data.state === "queued" ||
        (data.state === "running" && data.leaseUntil < Date.now())
      )
    )
      return null;
    const media = await tx.get(mediaRef(data.assetId));
    if (!media.exists) return null;
    const record = readMedia(media.data());
    if (record.state !== "processing" || record.expiresAt <= Date.now())
      return null;
    if ((data.attempts ?? 0) >= 3) {
      tx.update(jobRef, {
        state: "failed",
        errorCode: "ATTEMPTS_EXHAUSTED",
        updatedAt: Date.now(),
      });
      tx.update(media.ref, { state: "failed" });
      return null;
    }
    tx.update(jobRef, {
      state: "running",
      lease,
      leaseUntil: Date.now() + 300000,
      attempts: (data.attempts ?? 0) + 1,
      progress: 10,
    });
    return { assetId: data.assetId as string, record };
  });
  if (!job || !job.record.key) return;
  let directory: string | undefined;
  let result:
    { durationMs: number; width?: number; height?: number } | undefined;
  try {
    const remaining = Math.floor((job.record.expiresAt - Date.now()) / 1000);
    if (remaining < 1) throw new Error();
    const { ufsUrl } = await provider().generateSignedURL(job.record.key, {
      expiresIn: Math.min(60, remaining),
    });
    const response = await fetch(ufsUrl, {
      redirect: "error",
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok || !response.body) throw new Error();
    directory = await mkdtemp(join(tmpdir(), "twinkle-probe-"));
    const path = join(directory, "input");
    let bytes = 0;
    const limit = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        callback(
          bytes > job.record.size ? new Error("Size exceeded") : null,
          chunk,
        );
      },
    });
    const reader = response.body.getReader();
    async function* chunks() {
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) return;
          yield chunk.value;
        }
      } finally {
        await reader.cancel();
      }
    }
    await pipeline(
      Readable.from(chunks()),
      limit,
      createWriteStream(path, { mode: 0o600 }),
    );
    if (bytes !== job.record.size) throw new Error();
    result = await inspectMediaFile(path, job.record.type, job.record.purpose);
  } catch {
    // Provider and probe errors can contain private URLs or filenames.
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true });
  }
  await db.runTransaction(async (tx) => {
    const [jobSnapshot, media] = await Promise.all([
      tx.get(jobRef),
      tx.get(mediaRef(job.assetId)),
    ]);
    if (
      !jobSnapshot.exists ||
      !media.exists ||
      jobSnapshot.get("state") !== "running" ||
      jobSnapshot.get("lease") !== lease
    )
      return;
    const record = readMedia(media.data());
    if (record.state !== "processing" || record.expiresAt <= Date.now()) {
      tx.update(jobRef, { state: "canceled", updatedAt: Date.now() });
      return;
    }
    tx.update(jobRef, {
      state: result ? "succeeded" : "failed",
      progress: result ? 100 : 0,
      updatedAt: Date.now(),
      ...(result ? {} : { errorCode: "MEDIA_PROBE_FAILED" }),
    });
    tx.update(
      media.ref,
      result ? { state: "ready", ...result } : { state: "failed" },
    );
  });
}

export async function maintainMedia() {
  const db = projectStore();
  const expired = await db
    .collection("mediaRecords")
    .where("state", "in", [
      "reserved",
      "importing",
      "processing",
      "ready",
      "failed",
      "deleting",
    ])
    .where("nextCleanupAt", "<=", Date.now())
    .limit(20)
    .get();
  const { removeMedia } = await import("./media-lifecycle");
  let deleted = 0;
  for (const doc of expired.docs) if (await removeMedia(doc.id)) deleted++;
  const queued = await db
    .collection("mediaJobs")
    .where("state", "==", "queued")
    .limit(1)
    .get();
  const stalled = queued.empty
    ? await db
        .collection("mediaJobs")
        .where("state", "==", "running")
        .where("leaseUntil", "<=", Date.now())
        .limit(1)
        .get()
    : null;
  const next = queued.docs[0] ?? stalled?.docs[0];
  if (next) {
    if (next.get("editor")) await runEditorJob(next.id);
    else await runProbe(next.id);
  }
  await cleanOutputs();
  const sessions = await db
    .collection("mobileUploadSessions")
    .where("expiresAt", "<=", Date.now())
    .limit(100)
    .get();
  if (!sessions.empty) {
    const batch = db.batch();
    sessions.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
  return { deleted, processed: next ? 1 : 0, expiredSessions: sessions.size };
}
