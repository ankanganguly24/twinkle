import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; uploadId: string }> },
) {
  const params = await context.params;
  return handleMedia(request, "uploadGet", params.projectId, params.uploadId);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; uploadId: string }> },
) {
  const params = await context.params;
  return handleMedia(request, "delete", params.projectId, params.uploadId);
}
