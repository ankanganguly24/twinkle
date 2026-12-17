import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionToken, sameOrigin } from "@/features/account/auth-routes";
import { AccountApiError, getIdentity } from "@/features/account/firebase-api";
import { body, parse } from "@/features/projects/project-routes";
import { ProjectError } from "@/features/projects/project-service";
import { projectStore } from "@/features/projects/project-store";
import { activitySchema, checkInInput, updateCheckIn } from "./check-ins";

export async function recordCheckIn(request: NextRequest) {
  const reply = (data: unknown, status = 200) => NextResponse.json(data, {
    status, headers: { "Cache-Control": "no-store" },
  });
  try {
    if (!sameOrigin(request)) return reply({ error: "Origin not allowed." }, 403);
    const { uid } = await getIdentity(getSessionToken(request));
    const { timeZone } = parse(checkInInput, await body(request));
    const db = projectStore();
    const ref = db.collection("accounts").doc(uid).collection("activity").doc("check-ins");
    const now = new Date();
    return reply(await db.runTransaction(async tx => {
      const snapshot = await tx.get(ref);
      const previous = snapshot.exists ? activitySchema.parse(snapshot.data()) : null;
      const activity = updateCheckIn(previous, now, timeZone);
      if (activity !== previous) tx.set(ref, activity);
      return activity;
    }));
  } catch (error) {
    if (error instanceof AccountApiError || error instanceof ProjectError)
      return reply({ error: error.message }, error.status);
    return reply({ error: "Check-ins are temporarily unavailable." }, 503);
  }
}
