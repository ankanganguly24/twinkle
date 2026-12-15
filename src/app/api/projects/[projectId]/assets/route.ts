import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return handleMedia(request, "assets", params.projectId);
}
