import { NextResponse, type NextRequest } from "next/server";
import {
  AccountApiError,
  credentialsSchema,
  getOwnAccount,
  signInWithPassword,
  updateOwnProfile,
} from "./firebase-api";
import { profilePatchSchema } from "./profile";

const sessionCookie = "twinkle_session";
const headers = { "Cache-Control": "no-store" };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers });
}

function errorResponse(error: unknown) {
  if (error instanceof AccountApiError)
    return json({ error: error.message }, error.status);
  return json({ error: "The account service is unavailable." }, 502);
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  // Next.js can use the internal listen address for nextUrl.
  const host = request.headers.get("host") ?? request.nextUrl.host;
  return origin === null || origin === `${request.nextUrl.protocol}//${host}`;
}

function setSession(
  request: NextRequest,
  response: NextResponse,
  value: string,
  maxAge: number,
) {
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
    (request.headers.get("host") ?? request.nextUrl.host).replace(/:\d+$/, ""),
  );
  response.cookies.set(sessionCookie, value, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:" || !loopback,
    sameSite: "strict",
    path: "/api",
    maxAge,
  });
  return response;
}

async function readAccountJson(request: NextRequest): Promise<unknown> {
  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (mediaType !== "application/json")
    throw new AccountApiError(415, "Use application/json.");
  if (Number(request.headers.get("content-length")) > 8192) {
    throw new AccountApiError(413, "Request is too large.");
  }
  return request.json().catch(() => null);
}

export async function handleSignIn(request: NextRequest) {
  if (!sameOrigin(request)) return json({ error: "Origin not allowed." }, 403);
  try {
    const body = credentialsSchema.safeParse(await readAccountJson(request));
    if (!body.success)
      return json({ error: "Enter a valid email and password." }, 400);
    const { idToken, expiresIn } = await signInWithPassword(body.data);
    return setSession(
      request,
      json({ ok: true }),
      idToken,
      Math.min(expiresIn, 3600),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export function getSessionToken(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  const token =
    authorization === null
      ? request.cookies.get(sessionCookie)?.value
      : /^Bearer ([A-Za-z0-9._-]+)$/i.exec(authorization)?.[1];
  if (!token || token.length > 8192)
    throw new AccountApiError(401, "Sign in to continue.");
  return token;
}

export async function handleMe(request: NextRequest) {
  try {
    return json(await getOwnAccount(getSessionToken(request)));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleUpdateMe(request: NextRequest) {
  if (!sameOrigin(request)) return json({ error: "Origin not allowed." }, 403);
  try {
    const idToken = getSessionToken(request);
    const patch = profilePatchSchema.safeParse(await readAccountJson(request));
    if (!patch.success)
      return json({ error: "Provide at least one valid profile field." }, 400);
    return json(await updateOwnProfile(idToken, patch.data));
  } catch (error) {
    return errorResponse(error);
  }
}

export function handleSignOut(request: NextRequest) {
  if (!sameOrigin(request)) return json({ error: "Origin not allowed." }, 403);
  return setSession(
    request,
    new NextResponse(null, { status: 204, headers }),
    "",
    0,
  );
}
