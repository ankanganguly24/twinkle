import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { projectStore } from "../projects/project-store";
import { ProjectError } from "../projects/project-service";
import { resourceId } from "../projects/project-schema";
import { UTApi } from "uploadthing/server";

export const MAX_BYTES = 256 * 1024 * 1024;
export const MAX_STORAGE = 1024 * 1024 * 1024;
export const RETENTION = 7 * 24 * 60 * 60 * 1000;
export const mimeSchema = z.enum([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "audio/mpeg",
  "audio/wav",
  "image/png",
  "image/jpeg",
  "image/gif",
]);
export const uploadSchema = z
  .strictObject({
    size: z.number().int().positive().max(MAX_BYTES),
    type: mimeSchema,
    purpose: z.enum(["source", "audio", "image"]),
    name: z.string().trim().min(1).max(160),
  })
  .refine((v) =>
    v.purpose === "source"
      ? v.type.startsWith("video/")
      : v.type.startsWith(v.purpose + "/"),
  );
const recordSchema = z.object({
  uid: z.string(),
  projectId: resourceId,
  size: z.number().int().positive(),
  type: mimeSchema,
  purpose: z.enum(["source", "audio", "image"]),
  name: z.string(),
  state: z.enum([
    "reserved",
    "importing",
    "processing",
    "ready",
    "failed",
    "deleting",
    "expired",
  ]),
  createdAt: z.number(),
  expiresAt: z.number(),
  key: z.string().optional(),
  durationMs: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  jobId: z.string().optional(),
  visibility: z.enum(["private", "public"]).optional(),
});
export type MediaRecord = z.infer<typeof recordSchema>;
export const readMedia = (data: unknown) => recordSchema.parse(data);
export const mediaRef = (id: string) =>
  projectStore().collection("mediaRecords").doc(id);
export const projectRef = (uid: string, id: string) =>
  projectStore().collection("accounts").doc(uid).collection("projects").doc(id);
export const quotaRef = (uid: string) =>
  projectStore().collection("mediaQuotas").doc(uid);
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function provider() {
  if (!process.env.UPLOADTHING_TOKEN)
    throw new ProjectError(503, "Storage is not configured.");
  return new UTApi({ logLevel: "Error" });
}
export function requireStorage(visibility: "private" | "public" = "private") {
  if (
    !process.env.UPLOADTHING_TOKEN ||
    (visibility === "private"
      ? process.env.UPLOADTHING_PRIVATE_ENABLED !== "1"
      : process.env.UPLOADTHING_PUBLIC_ENABLED !== "1")
  )
    throw new ProjectError(503, "Requested storage is not configured.");
}
export function checkSecret(
  actual: string | null,
  expected: string | undefined,
) {
  if (!actual || !expected || actual.length !== expected.length) return false;
  return timingSafeEqual(
    Buffer.from(digest(actual)),
    Buffer.from(digest(expected)),
  );
}
export function publicMedia(id: string, record: MediaRecord) {
  const {
    name,
    size,
    type,
    purpose,
    state,
    createdAt,
    expiresAt,
    durationMs,
    width,
    height,
    jobId,
  } = record;
  return {
    id,
    name,
    size,
    type,
    purpose,
    state,
    createdAt,
    expiresAt,
    durationMs,
    width,
    height,
    jobId,
  };
}
export function assertOwned(
  record: MediaRecord,
  uid: string,
  projectId: string,
) {
  if (record.uid !== uid || record.projectId !== projectId)
    throw new ProjectError(404, "Resource not found.");
}
export async function reserveUpload(
  uid: string,
  projectId: string,
  input: z.infer<typeof uploadSchema>,
  key: string,
  source?: string,
  visibility: "private" | "public" = "private",
) {
  requireStorage(visibility);
  const db = projectStore();
  const id = digest(uid + ":" + projectId + ":" + key);
  const ref = mediaRef(id);
  const fingerprint = digest(JSON.stringify({ input, source, visibility }));
  return db.runTransaction(async (tx) => {
    const [project, existing, quota] = await Promise.all([
      tx.get(projectRef(uid, projectId)),
      tx.get(ref),
      tx.get(quotaRef(uid)),
    ]);
    if (!project.exists) throw new ProjectError(404, "Project not found.");
    if (existing.exists) {
      const record = readMedia(existing.data());
      if (existing.get("fingerprint") !== fingerprint)
        throw new ProjectError(409, "Idempotency key conflicts.");
      if (record.state === "expired" || record.expiresAt <= Date.now())
        throw new ProjectError(410, "Upload expired.");
      return publicMedia(id, record);
    }
    const now = Date.now();
    const used = quota.exists
      ? z.number().nonnegative().parse(quota.get("bytes"))
      : 0;
    const windowStart = quota.exists
      ? z.number().parse(quota.get("windowStart"))
      : now;
    const count =
      quota.exists && now - windowStart < 3600000
        ? z.number().int().parse(quota.get("count"))
        : 0;
    if (used + input.size > MAX_STORAGE || count >= 30)
      throw new ProjectError(429, "Storage or upload limit reached.");
    const record: MediaRecord = {
      ...input,
      visibility,
      uid,
      projectId,
      state: "reserved",
      createdAt: now,
      expiresAt: now + 3600000,
    };
    tx.set(ref, { ...record, fingerprint, nextCleanupAt: record.expiresAt });
    tx.set(quotaRef(uid), {
      bytes: used + input.size,
      windowStart: count ? windowStart : now,
      count: count + 1,
    });
    tx.update(project.ref, {
      mediaCount: (project.get("mediaCount") ?? 0) + 1,
    });
    return publicMedia(id, record);
  });
}
export async function verifyReservation(
  uid: string,
  projectId: string,
  id: string,
  size: number,
  type: string,
  visibility: "private" | "public" = "private",
) {
  requireStorage(visibility);
  const [project, snapshot] = await Promise.all([
    projectRef(uid, projectId).get(),
    mediaRef(id).get(),
  ]);
  if (!project.exists || !snapshot.exists)
    throw new ProjectError(404, "Upload not found.");
  const record = readMedia(snapshot.data());
  assertOwned(record, uid, projectId);
  if ((record.visibility ?? "private") !== visibility)
    throw new ProjectError(403, "Upload visibility does not match.");
  if (record.state !== "reserved" || record.expiresAt <= Date.now())
    throw new ProjectError(410, "Upload expired.");
  if (record.size !== size || record.type !== type)
    throw new ProjectError(400, "File differs from reservation.");
}
export async function finishUpload(
  uid: string,
  projectId: string,
  id: string,
  file: { key: string; size: number; type: string; customId: string | null },
) {
  const db = projectStore();
  const jobId = digest("probe:" + id);
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(mediaRef(id));
    if (!snapshot.exists) throw new ProjectError(404, "Upload not found.");
    const record = readMedia(snapshot.data());
    assertOwned(record, uid, projectId);
    if (
      record.key === file.key &&
      ["processing", "ready", "failed"].includes(record.state)
    )
      return { assetId: id, jobId };
    const project = await tx.get(projectRef(uid, projectId));
    if (
      !project.exists ||
      !["reserved", "importing"].includes(record.state) ||
      record.expiresAt <= Date.now() ||
      file.customId !== id ||
      file.size !== record.size ||
      file.type !== record.type
    )
      throw new ProjectError(409, "Upload is no longer valid.");
    tx.update(snapshot.ref, {
      key: file.key,
      state: "processing",
      expiresAt: Date.now() + RETENTION,
      nextCleanupAt: Date.now() + RETENTION,
      jobId,
    });
    tx.create(db.collection("mediaJobs").doc(jobId), {
      uid,
      projectId,
      assetId: id,
      operation: "probe",
      state: "queued",
      progress: 0,
      createdAt: Date.now(),
      attempts: 0,
    });
    return { assetId: id, jobId };
  });
}
