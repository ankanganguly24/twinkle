import "server-only";
import { UTFile } from "uploadthing/server";
import { z } from "zod";
import { MAX_IMPORT_BYTES } from "./media-input";
import { projectStore } from "../projects/project-store";
import { ProjectError } from "../projects/project-service";
import {
  uploadSchema,
  reserveUpload,
  mediaRef,
  readMedia,
  provider,
  finishUpload,
} from "./media-store";

export const importSchema = z.strictObject({
  url: z.url().max(2048),
  rightsConfirmed: z.literal(true),
  file: uploadSchema.refine((file) => file.size <= MAX_IMPORT_BYTES),
});
export async function importMedia(
  uid: string,
  projectId: string,
  input: z.infer<typeof importSchema>,
  key: string,
) {
  const url = new URL(input.url);
  const hosts = (process.env.MEDIA_IMPORT_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !hosts.includes(url.hostname.toLowerCase())
  )
    throw new ProjectError(403, "Source host is not approved.");
  const upload = await reserveUpload(
    uid,
    projectId,
    input.file,
    "import_" + key,
    input.url,
  );
  const ref = mediaRef(upload.id);
  const claimed = await projectStore().runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const record = readMedia(snapshot.data());
    if (record.state !== "reserved") return false;
    tx.update(ref, { state: "importing" });
    return true;
  });
  if (!claimed) return upload;
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok || !response.body) throw new Error();
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > input.file.size) throw new Error();
        chunks.push(new Uint8Array(part.value));
      }
    } finally {
      await reader.cancel();
    }
    if (size !== input.file.size) throw new Error();
    const file = new UTFile(chunks, input.file.name, {
      type: input.file.type,
      customId: upload.id,
    });
    const result = await provider().uploadFiles(file, { acl: "private" });
    if (result.error || !result.data) throw new Error();
    await finishUpload(uid, projectId, upload.id, result.data);
    return { ...upload, state: "processing" as const };
  } catch {
    await projectStore().runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      if (snapshot.exists && snapshot.get("state") === "importing")
        tx.update(ref, {
          state: "deleting",
          expiresAt: Date.now(),
          nextCleanupAt: Date.now(),
        });
    });
    throw new ProjectError(502, "Import failed. Retry with a new key.");
  }
}
