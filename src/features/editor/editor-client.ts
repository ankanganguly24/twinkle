"use client";

import { z } from "zod";
import { auth, configured } from "@/features/account/firebase";

const objectResponse = z.record(z.string(), z.unknown());
const savedEditSchema = z.object({
  revisionId: z.string().nullable(),
  version: z.number().int().nonnegative(),
  edit: objectResponse,
});
const revisionsSchema = z.object({
  revisions: z.array(z.object({ id: z.string(), version: z.number(), createdAt: z.number() })),
  nextCursor: z.number().nullable(),
});
const exportsSchema = z.object({
  exports: z.array(z.object({ id: z.string(), state: z.string(), format: z.string().nullable(), createdAt: z.number().optional() }).passthrough()),
  nextCursor: z.string().nullable(),
});
const jobResponse = z.object({ jobId: z.string(), exportId: z.string(), state: z.string() });
const catalogResponse = z.object({
  languages: z.array(z.string()),
  effects: z.array(z.string()),
  transitions: z.array(z.string()),
  motion: z.array(z.string()),
  styles: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
  presets: z.array(z.string()),
  formats: z.array(z.string()),
});
export type SavedEdit = z.infer<typeof savedEditSchema> & { etag: string };
export type EditorRevision = z.infer<typeof revisionsSchema>["revisions"][number];

export class EditorRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function editorFetch(path: string, options: RequestInit = {}) {
  if (!configured || !auth().currentUser) throw new Error("Sign in to use editor tools.");
  const user = auth().currentUser;
  if (!user) throw new Error("Sign in to use editor tools.");
  const response = await fetch(path, {
    ...options,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${await user.getIdToken()}`,
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const value: unknown = await response.json().catch(() => null);
    const parsed = z.object({ error: z.string() }).safeParse(value);
    throw new EditorRequestError(parsed.success ? parsed.data.error : "Editor request could not be completed.", response.status);
  }
  return response;
}

async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestInit = {},
): Promise<{ data: T; etag: string | null }> {
  const response = await editorFetch(path, options);
  if (response.status === 204) return { data: schema.parse(undefined), etag: response.headers.get("etag") };
  return { data: schema.parse(await response.json()), etag: response.headers.get("etag") };
}

const empty = z.undefined();
function projectPath(projectId: string, tail = "") {
  return `/api/projects/${encodeURIComponent(projectId)}${tail}`;
}
export async function getEdit(projectId: string) {
  const result = await request(projectPath(projectId, "/edit"), savedEditSchema);
  return { ...result.data, etag: result.etag ?? `"${result.data.version}"` };
}
export async function patchEdit(projectId: string, version: string, input: unknown) {
  const result = await request(projectPath(projectId, "/edit"), savedEditSchema, {
    method: "PATCH", headers: { "If-Match": version }, body: JSON.stringify(input),
  });
  return { ...result.data, etag: result.etag ?? `"${result.data.version}"` };
}
export async function replaceEdit(projectId: string, version: string, edit: unknown) {
  const result = await request(projectPath(projectId, "/edit"), savedEditSchema, {
    method: "PUT", headers: { "If-Match": version }, body: JSON.stringify(edit),
  });
  return { ...result.data, etag: result.etag ?? `"${result.data.version}"` };
}
export async function getRevisions(projectId: string) {
  return (await request(projectPath(projectId, "/revisions"), revisionsSchema)).data;
}
export async function getRevision(projectId: string, revisionId: string) {
  return (await request(projectPath(projectId, `/revisions/${encodeURIComponent(revisionId)}`), savedEditSchema)).data;
}
export async function restoreRevision(projectId: string, revisionId: string, version: string) {
  return (await request(projectPath(projectId, `/revisions/${encodeURIComponent(revisionId)}/restore`), savedEditSchema, { method: "POST", headers: { "If-Match": version } })).data;
}
export async function getCaptions(projectId: string, revisionId?: string) {
  const path = projectPath(projectId, `/captions${revisionId ? `?revisionId=${encodeURIComponent(revisionId)}` : ""}`);
  return (await request(path, z.object({ revisionId: z.string().nullable(), version: z.number(), tracks: z.array(objectResponse) }))).data;
}
export async function patchCaptions(projectId: string, trackId: string, version: string, operations: unknown) {
  return (await request(projectPath(projectId, `/captions/${encodeURIComponent(trackId)}`), savedEditSchema, {
    method: "PATCH", headers: { "If-Match": version }, body: JSON.stringify(operations),
  })).data;
}
export async function saveCaptions(projectId: string, trackId: string, version: string, track: unknown) {
  return (await request(projectPath(projectId, `/captions/${encodeURIComponent(trackId)}`), savedEditSchema, {
    method: "PUT", headers: { "If-Match": version }, body: JSON.stringify(track),
  })).data;
}
export async function importCaptions(projectId: string, content: string, language: string) {
  return (await request(projectPath(projectId, "/captions/imports"), z.object({ track: objectResponse, issues: z.array(z.string()) }), {
    method: "POST", body: JSON.stringify({ content, language }),
  })).data;
}
export async function deleteCaptions(projectId: string, trackId: string, version: string) {
  return (await request(projectPath(projectId, `/captions/${encodeURIComponent(trackId)}`), savedEditSchema, {
    method: "DELETE", headers: { "If-Match": version },
  })).data;
}
export async function saveThumbnail(projectId: string, version: string, input: unknown) {
  return (await request(projectPath(projectId, "/thumbnail"), savedEditSchema, {
    method: "PUT", headers: { "If-Match": version }, body: JSON.stringify(input),
  })).data;
}
export async function getTranscript(projectId: string, assetId?: string) {
  const suffix = assetId ? `?assetId=${encodeURIComponent(assetId)}` : "";
  return (await request(projectPath(projectId, `/transcript${suffix}`), objectResponse)).data;
}
export async function updateMix(projectId: string, version: string, mix: unknown) {
  return (await request(projectPath(projectId, "/audio-mix"), objectResponse, {
    method: "PATCH", headers: { "If-Match": version }, body: JSON.stringify(mix),
  })).data;
}
export async function requestEditorJob(
  projectId: string,
  endpoint: "previews" | "exports" | "processing-jobs",
  input: unknown,
  idempotencyKey = crypto.randomUUID(),
) {
  return (await request(projectPath(projectId, `/${endpoint}`), jobResponse, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  })).data;
}
export async function listEditorJobs(projectId: string) {
  return (await request(projectPath(projectId, "/exports"), exportsSchema)).data;
}
export async function getEditorJob(projectId: string, jobId: string) {
  return (await request(projectPath(projectId, `/exports/${encodeURIComponent(jobId)}`), objectResponse)).data;
}
export async function loadEditorOutput(projectId: string, jobId: string, signal?: AbortSignal) {
  const path = projectPath(projectId, `/exports/${encodeURIComponent(jobId)}`);
  const detail = (await request(path, z.object({ downloadUrl: z.string().optional(), downloadBytes: z.int().positive().optional() }))).data;
  if (!detail.downloadUrl) throw new Error("This file is not ready to download.");
  const url = new URL(detail.downloadUrl, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname !== path ||
    !url.searchParams.has("download") || !url.searchParams.has("until")) {
    throw new Error("The download link is invalid.");
  }
  const target = path + url.search;
  if (!detail.downloadBytes) return editorFetch(target, { redirect: "error", signal });
  const size = detail.downloadBytes;
  const step = 3 * 1024 ** 2;
  const range = async (start: number) => {
    const end = Math.min(size - 1, start + step - 1);
    const response = await editorFetch(target, { redirect: "error", signal, headers: { Range: `bytes=${start}-${end}` } });
    if (response.status !== 206 || response.headers.get("Content-Range") !== `bytes ${start}-${end}/${size}`)
      throw new Error("The download was incomplete.");
    return response;
  };
  async function readChunk(response: Response, start: number) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== Math.min(step, size - start)) throw new Error("The download was incomplete.");
    return bytes;
  }
  const first = await range(0);
  let offset = Math.min(size, step);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) { controller.enqueue(await readChunk(first, 0)); },
    async pull(controller) {
      if (offset >= size) { controller.close(); return; }
      const response = await range(offset);
      const chunk = await readChunk(response, offset);
      offset += chunk.length;
      controller.enqueue(chunk);
    },
  });
  const headers = new Headers(first.headers);
  headers.delete("Content-Range");
  headers.set("Content-Length", String(size));
  return new Response(stream, { headers });
}
export async function downloadEditorOutput(projectId: string, jobId: string) {
  const response = await loadEditorOutput(projectId, jobId);
  const name = /filename="(twinkle\.[a-z0-9]+)"/i.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = name ?? "twinkle-export";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
}

export async function getEditorCatalog() {
  return (await request("/api/editor/catalog", catalogResponse)).data;
}
export async function listStyles() {
  return (await request("/api/styles", z.object({ styles: z.array(objectResponse), nextCursor: z.string().nullable() }))).data;
}
export async function saveStyle(input: unknown, styleId?: string) {
  const path = styleId ? `/api/styles/${encodeURIComponent(styleId)}` : "/api/styles";
  return (await request(path, objectResponse, { method: styleId ? "PATCH" : "POST", body: JSON.stringify(input) })).data;
}
export async function removeStyle(styleId: string) {
  await request(`/api/styles/${encodeURIComponent(styleId)}`, empty, { method: "DELETE" });
}
export async function listBrandKits() {
  return (await request("/api/brand-kits", z.object({ kits: z.array(objectResponse), nextCursor: z.string().nullable() }))).data;
}
export async function saveBrandKit(input: unknown, kitId?: string) {
  const path = kitId ? `/api/brand-kits/${encodeURIComponent(kitId)}` : "/api/brand-kits";
  return (await request(path, objectResponse, { method: kitId ? "PATCH" : "POST", body: JSON.stringify(input) })).data;
}
export async function removeBrandKit(kitId: string) {
  await request(`/api/brand-kits/${encodeURIComponent(kitId)}`, empty, { method: "DELETE" });
}
export async function getDictionary() {
  return (await request("/api/dictionary", z.object({ entries: z.array(objectResponse) }))).data;
}
export async function updateDictionary(input: unknown) {
  return (await request("/api/dictionary", z.object({ entries: z.array(objectResponse) }), { method: "PUT", body: JSON.stringify(input) })).data;
}
export async function getStockMedia(search: string, type?: "b-roll" | "image") {
  const params = new URLSearchParams({ search });
  if (type) params.set("type", type);
  return (await request(`/api/media-library?${params}`, z.object({ assets: z.array(objectResponse) }))).data;
}
export async function listLibraryAssets() {
  return (await request("/api/library/assets", z.object({ assets: z.array(objectResponse), nextCursor: z.string().nullable() }))).data;
}
export async function registerLibraryAsset(input: unknown) {
  return (await request("/api/library/assets", objectResponse, { method: "POST", body: JSON.stringify(input) })).data;
}
export async function removeLibraryAsset(assetId: string) {
  await request(`/api/library/assets/${encodeURIComponent(assetId)}`, empty, { method: "DELETE" });
}

export async function retryEditorJob(projectId: string, jobId: string) {
  return (await request(projectPath(projectId, `/jobs/${encodeURIComponent(jobId)}/retry`), objectResponse, {
    method: "POST",
  })).data;
}
