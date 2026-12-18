"use client";

import { z } from "zod";
import { auth, configured } from "@/features/account/firebase";

const mediaSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().nonnegative(),
  type: z.string(),
  purpose: z.enum(["source", "audio", "image"]),
  state: z.enum(["reserved", "importing", "processing", "ready", "failed", "deleting", "expired"]),
  createdAt: z.number(),
  expiresAt: z.number(),
  durationMs: z.number().nullable().optional(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
  jobId: z.string().nullable().optional(),
});
const capabilitiesSchema = z.object({
  uploads: z.boolean(),
  publicUploads: z.boolean(),
  operations: z.array(z.string()),
  hostedTranscription: z.boolean().default(false),
  maxFileBytes: z.number(),
  maxDurationMs: z.number(),
  retentionDays: z.number(),
});
const usageSchema = z.object({ usedBytes: z.number(), maxBytes: z.number() });
const assetsSchema = z.object({ assets: z.array(mediaSchema), nextCursor: z.string().nullable() });
const jobSchema = z.object({
  id: z.string(),
  state: z.enum(["queued", "running", "completed", "succeeded", "failed", "canceled"]),
  progress: z.number().optional(),
  assetId: z.string().optional(),
  errorCode: z.string().nullable().optional(),
});
export type MediaAsset = z.infer<typeof mediaSchema>;
export type MediaCapabilities = z.infer<typeof capabilitiesSchema>;
export type MediaUsage = z.infer<typeof usageSchema>;

export async function mediaRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestInit = {},
): Promise<T> {
  if (!configured || !auth().currentUser) throw new Error("Sign in to manage cloud media.");
  const token = await auth().currentUser!.getIdToken();
  const response = await fetch(path, {
    ...options,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error
      : "The media request could not be completed.";
    throw new Error(message);
  }
  if (response.status === 204) return schema.parse(undefined);
  return schema.parse(await response.json());
}

const emptySchema = z.undefined();
export async function getMediaCapabilities() {
  return mediaRequest("/api/capabilities", capabilitiesSchema);
}
export async function getMediaUsage() {
  return mediaRequest("/api/usage", usageSchema);
}
export async function estimateMedia(size: number) {
  return mediaRequest("/api/processing/estimates", z.object({ bytes: z.number(), maxBytes: z.number() }), {
    method: "POST",
    body: JSON.stringify({ size }),
  });
}
export async function listProjectAssets(projectId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/assets`,
    assetsSchema,
  );
}
export async function reserveProjectUpload(
  projectId: string,
  file: File,
  visibility: "private" | "public",
  purpose: "source" | "audio" = "source",
) {
  const input = {
    name: file.name,
    size: file.size,
    type: file.type,
    purpose,
  };
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/uploads`,
    z.object({ upload: mediaSchema, endpoint: z.enum(["privateMedia", "publicMedia"]) }),
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify(
        visibility === "public" ? { publicConsent: true, file: input } : input,
      ),
    },
  );
}
export async function completeProjectUpload(projectId: string, uploadId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/uploads/${encodeURIComponent(uploadId)}/complete`,
    mediaSchema,
    { method: "POST", body: JSON.stringify({}) },
  );
}
export async function getProjectUpload(projectId: string, uploadId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/uploads/${encodeURIComponent(uploadId)}`,
    mediaSchema,
  );
}
export async function requestAssetPlayback(projectId: string, assetId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(assetId)}/playback`,
    z.object({ url: z.url(), expiresAt: z.number(), mediaExpiresAt: z.number() }),
  );
}
export async function deleteProjectAsset(projectId: string, assetId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/assets/${encodeURIComponent(assetId)}`,
    z.object({ deleted: z.boolean() }),
    { method: "DELETE" },
  );
}
export async function deleteProjectUpload(projectId: string, uploadId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/uploads/${encodeURIComponent(uploadId)}`,
    z.object({ deleted: z.boolean() }),
    { method: "DELETE" },
  );
}
export async function getMediaJob(projectId: string, jobId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/jobs/${encodeURIComponent(jobId)}`,
    jobSchema,
  );
}
export async function retryMediaJob(projectId: string, jobId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/jobs/${encodeURIComponent(jobId)}/retry`,
    jobSchema,
    { method: "POST", body: JSON.stringify({}) },
  );
}
export async function cancelMediaJob(projectId: string, jobId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/jobs/${encodeURIComponent(jobId)}/cancel`,
    jobSchema,
    { method: "POST", body: JSON.stringify({}) },
  );
}
export async function startMediaInspection(projectId: string, assetId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/processing-jobs`,
    z.object({ jobId: z.string() }),
    { method: "POST", body: JSON.stringify({ operation: "inspect_media", assetId }) },
  );
}
export async function importProjectAsset(projectId: string, input: {
  url: string;
  rightsConfirmed: true;
  file: { name: string; size: number; type: string; purpose: "source" };
}) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/imports`,
    mediaSchema,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify(input),
    },
  );
}
export async function createMobileUploadSession(projectId: string, publicConsent = false) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/mobile-upload-sessions`,
    z.object({ id: z.string(), grant: z.string(), expiresAt: z.number(), visibility: z.enum(["private", "public"]).default("private") }),
    { method: "POST", body: JSON.stringify(publicConsent ? { publicConsent: true } : {}) },
  );
}
export async function getMobileUploadSession(projectId: string, sessionId: string) {
  return mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/mobile-upload-sessions/${encodeURIComponent(sessionId)}`,
    z.object({ id: z.string(), state: z.enum(["waiting", "claimed", "processing", "completed", "failed", "expired", "canceled"]), expiresAt: z.number(), uploadId: z.string().nullable() }),
  );
}
export async function cancelMobileUploadSession(projectId: string, sessionId: string) {
  await mediaRequest(
    `/api/projects/${encodeURIComponent(projectId)}/mobile-upload-sessions/${encodeURIComponent(sessionId)}`,
    emptySchema,
    { method: "DELETE" },
  );
}
