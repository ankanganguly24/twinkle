import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { z } from "zod";
import { provider } from "../media/media-store";
import { fail } from "./schema";
import { decryptOutputRange, encryptedRange, encryptOutput, outputChunkSize } from "./output-encryption";

export const maxCloudOutputBytes = 80 * outputChunkSize;
export const cloudInputLimit = 120 * outputChunkSize;
export const cloudOutputSchema = z.object({
  key: z.string().min(1),
  secret: z.string().regex(/^[a-f0-9]{64}$/),
  size: z.int().positive().max(maxCloudOutputBytes),
});
export type CloudOutput = z.infer<typeof cloudOutputSchema>;

export function usesCloudOutput() {
  return process.env.VERCEL === "1";
}

export async function saveCloudOutput(path: string, jobId: string): Promise<CloudOutput> {
  const { size } = await stat(path);
  if (size < 1 || size > maxCloudOutputBytes) fail("This render exceeds the hosted download limit.", 413);
  const file = await readFile(path);
  const secret = randomBytes(32);
  const encrypted = encryptOutput(file, secret);
  const uploaded = await provider().uploadFiles(new File([new Uint8Array(encrypted)], `twinkle-${jobId}-${randomUUID()}.bin`, { type: "application/octet-stream" }), {
    ...(process.env.UPLOADTHING_PRIVATE_ENABLED === "1" ? { acl: "private" } : {}),
  });
  if (!uploaded.data) fail("Could not store the rendered file.", 502);
  return { key: uploaded.data.key, secret: secret.toString("hex"), size };
}

export async function loadCloudRange(file: CloudOutput, start: number, end: number) {
  const { from, to } = encryptedRange(file.size, start, end);
  const { ufsUrl } = await provider().generateSignedURL(file.key, { expiresIn: 60 });
  const response = await fetch(ufsUrl, { headers: { Range: `bytes=${from}-${to}` }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (response.status !== 206 || Number(response.headers.get("Content-Length")) !== to - from + 1) {
    await response.body?.cancel();
    fail("Could not retrieve the rendered file.", 502);
  }
  const encrypted = Buffer.from(await response.arrayBuffer());
  const secret = Buffer.from(file.secret, "hex");
  return decryptOutputRange(encrypted, secret, file.size, start, end);
}
