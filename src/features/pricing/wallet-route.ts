import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getSessionToken, sameOrigin } from "@/features/account/auth-routes";
import { AccountApiError, getIdentity } from "@/features/account/firebase-api";
import { packId } from "./offers";
import { readWallet, updateWallet } from "./wallet-store";

const inputSchema = z.union([
  z.strictObject({ code: z.string().trim().min(1).max(40).toUpperCase() }),
  z.strictObject({ pack: packId }),
]);
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function readInput(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) throw new AccountApiError(400, "Missing request body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1024) {
      await reader.cancel();
      throw new AccountApiError(413, "Request is too large.");
    }
    chunks.push(value);
  }
  try {
    return inputSchema.parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    throw new AccountApiError(400, "Enter a coupon code or choose a pack.");
  }
}

export async function handleWallet(request: NextRequest) {
  try {
    if (request.method === "POST" && !sameOrigin(request)) return reply({ error: "Origin not allowed." }, 403);
    const { uid } = await getIdentity(getSessionToken(request));
    if (request.method === "GET") return reply(await readWallet(uid));
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json")
      return reply({ error: "Use application/json." }, 415);
    const result = await updateWallet(uid, await readInput(request));
    if (result.kind === "invalid") return reply({ error: "That coupon code is invalid." }, 404);
    if (result.kind === "exhausted") return reply({ error: "All welcome coupons have been claimed." }, 409);
    return reply(result.wallet);
  } catch (error) {
    if (error instanceof AccountApiError) return reply({ error: error.message }, error.status);
    return reply({ error: "The token wallet is temporarily unavailable." }, 503);
  }
}
