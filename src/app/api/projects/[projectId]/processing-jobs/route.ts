import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export const maxDuration = 300;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return handleMedia(request, "process", params.projectId);
}
