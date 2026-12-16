"use client";

import { z } from "zod";
import { auth, configured } from "@/features/account/firebase";
import { briefSchema, resourceId } from "./project-schema";

const savedProjectSchema = z.object({
  id: resourceId,
  title: z.string(),
  status: z.enum(["draft", "archived"]),
  folderId: resourceId.nullable(),
  brief: briefSchema.nullable().optional(),
  hasBrief: z.boolean().optional(),
  version: z.number().int().positive(),
  mediaCount: z.number().int().nonnegative().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
const savedFolderSchema = z.object({
  id: resourceId,
  name: z.string(),
  order: z.number(),
  projectCount: z.number().int().nonnegative(),
  version: z.number().int().positive(),
});
const listSchema = z.object({
  projects: z.array(savedProjectSchema),
  nextCursor: z.string().nullable(),
});
const foldersSchema = z.object({ folders: z.array(savedFolderSchema) });
export type SavedProject = z.infer<typeof savedProjectSchema>;
export type SavedFolder = z.infer<typeof savedFolderSchema>;
export type SavedBrief = z.infer<typeof briefSchema>;

export class ProjectRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestInit = {},
): Promise<T> {
  if (!configured || !auth().currentUser)
    throw new ProjectRequestError("Sign in to manage saved projects.", 401);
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
    const message =
      typeof body === "object" && body !== null && "error" in body &&
      typeof body.error === "string"
        ? body.error
        : "The project request could not be completed.";
    throw new ProjectRequestError(message, response.status);
  }
  if (response.status === 204) return schema.parse(undefined);
  return schema.parse(await response.json());
}

const emptySchema = z.undefined();
const projectEnvelopeSchema = z.object({ project: savedProjectSchema }).or(savedProjectSchema);
function projectFrom(value: z.infer<typeof projectEnvelopeSchema>) {
  return "project" in value ? value.project : value;
}
export async function listSavedProjects(cursor?: string, search?: string, status?: "draft" | "archived") {
  const params = new URLSearchParams({ limit: "20", sort: search ? "title" : "recent" });
  if (cursor) params.set("cursor", cursor);
  if (search) params.set("search", search);
  if (status) params.set("status", status);
  return request(`/api/projects?${params}`, listSchema);
}
export async function listProjectFolders() {
  return request("/api/project-folders", foldersSchema);
}
export async function getSavedProject(id: string) {
  const value = await request(`/api/projects/${encodeURIComponent(id)}`, projectEnvelopeSchema);
  return { project: projectFrom(value), etag: `"${projectFrom(value).version}"` };
}
export async function createSavedProject(input: {
  title: string;
  brief?: SavedBrief | null;
  folderId?: string | null;
}) {
  const value = await request("/api/projects", projectEnvelopeSchema, {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(input),
  });
  return { project: projectFrom(value), etag: `"${projectFrom(value).version}"` };
}
export async function updateSavedProject(
  id: string,
  etag: string,
  input: Record<string, unknown>,
) {
  const value = await request(
    `/api/projects/${encodeURIComponent(id)}`,
    projectEnvelopeSchema,
    {
      method: "PATCH",
      headers: { "If-Match": etag },
      body: JSON.stringify(input),
    },
  );
  return { project: projectFrom(value), etag: `"${projectFrom(value).version}"` };
}
export async function deleteSavedProject(id: string) {
  await request(`/api/projects/${encodeURIComponent(id)}`, emptySchema, { method: "DELETE" });
}
export async function duplicateSavedProject(id: string) {
  const value = await request(
    `/api/projects/${encodeURIComponent(id)}/duplicate`,
    projectEnvelopeSchema,
    { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() } },
  );
  return projectFrom(value);
}
export async function createProjectFolder(name: string) {
  return request(
    "/api/project-folders",
    savedFolderSchema,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ name }),
    },
  );
}
export async function updateProjectFolder(
  id: string,
  input: { name?: string; order?: number },
) {
  return request(
    `/api/project-folders/${encodeURIComponent(id)}`,
    savedFolderSchema,
    { method: "PATCH", body: JSON.stringify(input) },
  );
}
export async function deleteProjectFolder(id: string) {
  await request(`/api/project-folders/${encodeURIComponent(id)}`, emptySchema, { method: "DELETE" });
}
