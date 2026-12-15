import type { NextRequest } from "next/server";
import { handleMobile } from "@/features/media/mobile-routes";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; sessionId: string }> },
) {
  const params = await context.params;
  return handleMobile(request, "status", params.projectId, params.sessionId);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; sessionId: string }> },
) {
  const params = await context.params;
  return handleMobile(request, "cancel", params.projectId, params.sessionId);
}
