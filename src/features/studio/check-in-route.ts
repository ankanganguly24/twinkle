import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionToken, sameOrigin } from "@/features/account/auth-routes";
import { AccountApiError, getIdentity } from "@/features/account/firebase-api";
import { body, parse } from "@/features/projects/project-routes";
import { ProjectError } from "@/features/projects/project-service";
import { checkInInput } from "./check-ins";
import { recordOwnCheckIn } from "./check-in-store";

export async function recordCheckIn(request: NextRequest) {
  const reply = (data: unknown, status = 200) => NextResponse.json(data, {
    status, headers: { "Cache-Control": "no-store" },
  });
  try {
    if (!sameOrigin(request)) return reply({ error: "Origin not allowed." }, 403);
    const idToken = getSessionToken(request);
    const { uid } = await getIdentity(idToken);
    const { timeZone } = parse(checkInInput, await body(request));
    return reply(await recordOwnCheckIn(idToken, uid, timeZone));
  } catch (error) {
    if (error instanceof AccountApiError || error instanceof ProjectError)
      return reply({ error: error.message }, error.status);
    return reply({ error: "Check-ins are temporarily unavailable." }, 503);
  }
}
