import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getIdentity, AccountApiError } from "../account/firebase-api";
import { getSessionToken, sameOrigin } from "../account/auth-routes";
import { body, parse } from "../projects/project-routes";
import { ProjectError } from "../projects/project-service";
import { resourceId } from "../projects/project-schema";
import {
  createMobile,
  mobileStatus,
  claimMobile,
  claimSchema,
} from "./mobile-upload";

export async function handleMobile(
  request: NextRequest,
  action: "create" | "status" | "cancel" | "claim",
  projectId?: string,
  id?: string,
) {
  const headers = { "Cache-Control": "no-store" };
  try {
    if (request.method !== "GET" && !sameOrigin(request))
      throw new ProjectError(403, "Origin not allowed.");
    if (action === "claim") {
      const input = parse(claimSchema, await body(request));
      return NextResponse.json(
        await claimMobile(parse(resourceId, id), input.grant, input.file, input.publicConsent),
        { status: 201, headers },
      );
    }
    const { uid } = await getIdentity(getSessionToken(request));
    const project = parse(resourceId, projectId);
    if (action === "create") {
      const hasBody = request.body && request.headers.get("content-length") !== "0" &&
        (request.headers.has("content-type") || request.headers.has("transfer-encoding"));
      const input = hasBody ? parse(z.strictObject({ publicConsent: z.literal(true).optional() }), await body(request)) : {};
      return NextResponse.json(await createMobile(uid, project, input.publicConsent ? "public" : "private"), {
        status: 201,
        headers,
      });
    }
    const result = await mobileStatus(
      uid,
      project,
      parse(resourceId, id),
      action === "cancel",
    );
    return action === "cancel"
      ? new NextResponse(null, { status: 204, headers })
      : NextResponse.json(result, { headers });
  } catch (error) {
    const status =
      error instanceof ProjectError || error instanceof AccountApiError
        ? error.status
        : 502;
    const message =
      error instanceof ProjectError || error instanceof AccountApiError
        ? error.message
        : "Mobile upload unavailable.";
    return NextResponse.json({ error: message }, { status, headers });
  }
}
