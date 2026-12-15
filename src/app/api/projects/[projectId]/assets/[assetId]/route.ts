import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; assetId: string }> },
) {
  const params = await context.params;
  return handleMedia(request, "delete", params.projectId, params.assetId);
}
