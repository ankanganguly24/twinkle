import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getIdentity, AccountApiError } from "../account/firebase-api";
import { getSessionToken, sameOrigin } from "../account/auth-routes";
import {
  createProjectSchema,
  projectPatchSchema,
  projectListSchema,
  folderCreateSchema,
  folderPatchSchema,
  resourceId,
} from "./project-schema";
import {
  ProjectError,
  getProject,
  createProject,
  changeProject,
  listProjects,
  listFolders,
  createFolder,
  changeFolder,
} from "./project-service";

const headers = { "Cache-Control": "no-store" };
function providerErrorCode(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error))
    return "unknown";
  const code = error.code;
  return typeof code === "string" || typeof code === "number"
    ? String(code).slice(0, 80)
    : "unknown";
}
function response(data: unknown, status = 200, version?: number) {
  return NextResponse.json(data, {
    status,
    headers: { ...headers, ...(version ? { ETag: '"' + version + '"' } : {}) },
  });
}
export async function body(request: NextRequest) {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new ProjectError(415, "Use application/json.");
  const reader = request.body?.getReader();
  if (!reader) throw new ProjectError(400, "Missing request body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 65536) {
      await reader.cancel();
      throw new ProjectError(413, "Request is too large.");
    }
    chunks.push(chunk.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ProjectError(400, "Invalid JSON.");
  }
}
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ProjectError(400, "Invalid request fields.");
  return result.data;
}
export function key(request: NextRequest) {
  const value = request.headers.get("idempotency-key");
  if (!value || !/^[A-Za-z0-9_-]{16,128}$/.test(value))
    throw new ProjectError(400, "Provide a valid Idempotency-Key.");
  return value;
}
function version(request: NextRequest) {
  const value = request.headers.get("if-match");
  if (!value) throw new ProjectError(428, "Provide If-Match.");
  const match = /^"([1-9][0-9]{0,12})"$/.exec(value);
  if (!match) throw new ProjectError(400, "Invalid If-Match.");
  return Number(match[1]);
}
type Action =
  | "list"
  | "create"
  | "get"
  | "patch"
  | "delete"
  | "duplicate"
  | "folders"
  | "createFolder"
  | "patchFolder"
  | "deleteFolder";
export async function handleProject(
  request: NextRequest,
  action: Action,
  id?: string,
) {
  try {
    if (request.method !== "GET" && !sameOrigin(request))
      throw new ProjectError(403, "Origin not allowed.");
    const { uid } = await getIdentity(getSessionToken(request));
    if (id !== undefined) parse(resourceId, id);
    switch (action) {
      case "list": {
        const entries = request.nextUrl.searchParams;
        if (new Set(entries.keys()).size !== [...entries.keys()].length)
          throw new ProjectError(400, "Duplicate query parameters.");
        return response(
          await listProjects(
            uid,
            parse(projectListSchema, Object.fromEntries(entries)),
          ),
        );
      }
      case "create": {
        const result = await createProject(
          uid,
          parse(createProjectSchema, await body(request)),
          key(request),
        );
        return response(result, 201, result.version);
      }
      case "get": {
        const result = await getProject(uid, parse(resourceId, id));
        return response(result, 200, result.version);
      }
      case "patch": {
        const result = await changeProject(
          uid,
          parse(resourceId, id),
          parse(projectPatchSchema, await body(request)),
          version(request),
        );
        return response(result, 200, result?.version);
      }
      case "delete":
        await changeProject(uid, parse(resourceId, id), null);
        return new NextResponse(null, { status: 204, headers });
      case "duplicate": {
        const result = await createProject(
          uid,
          { title: "Copy" },
          key(request),
          parse(resourceId, id),
        );
        return response(result, 201, result.version);
      }
      case "folders":
        return response(await listFolders(uid));
      case "createFolder":
        return response(
          await createFolder(
            uid,
            parse(folderCreateSchema, await body(request)).name,
            key(request),
          ),
          201,
        );
      case "patchFolder":
        return response(
          await changeFolder(
            uid,
            parse(resourceId, id),
            parse(folderPatchSchema, await body(request)),
          ),
        );
      case "deleteFolder":
        await changeFolder(uid, parse(resourceId, id), null);
        return new NextResponse(null, { status: 204, headers });
    }
  } catch (error) {
    if (error instanceof ProjectError || error instanceof AccountApiError)
      return response({ error: error.message }, error.status);
    if (process.env.NODE_ENV === "development")
      console.error("Project storage request failed", {
        code: providerErrorCode(error),
      });
    const localError =
      providerErrorCode(error) === "9"
        ? "The Firestore index for saved projects is missing or still building. Retry after the index is ready."
        : "Local project storage needs Firebase Admin credentials for the configured Firebase project. Run gcloud auth application-default login or set GOOGLE_APPLICATION_CREDENTIALS.";
    return response(
      {
        error:
          process.env.NODE_ENV === "development"
            ? localError
            : "Project storage is temporarily unavailable.",
      },
      503,
    );
  }
}
