import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; uploadId: string }> },
) {
  const params = await context.params;
  return handleMedia(request, "complete", params.projectId, params.uploadId);
}
