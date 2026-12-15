import { NextResponse, type NextRequest } from "next/server";
import {
  AccountApiError,
  credentialsSchema,
  getOwnAccount,
  signInWithPassword,
} from "./firebase-api";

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

function sameOrigin(request: NextRequest) {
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

export async function handleSignIn(request: NextRequest) {
  if (!sameOrigin(request)) return json({ error: "Origin not allowed." }, 403);
  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (mediaType !== "application/json")
    return json({ error: "Use application/json." }, 415);
  if (Number(request.headers.get("content-length")) > 8192) {
    return json({ error: "Request is too large." }, 413);
  }
  const body = credentialsSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success)
    return json({ error: "Enter a valid email and password." }, 400);
  try {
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

export async function handleMe(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  const token =
    authorization === null
      ? request.cookies.get(sessionCookie)?.value
      : /^Bearer ([A-Za-z0-9._-]+)$/i.exec(authorization)?.[1];
  if (!token || token.length > 8192)
    return json({ error: "Sign in to continue." }, 401);
  try {
    return json(await getOwnAccount(token));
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
