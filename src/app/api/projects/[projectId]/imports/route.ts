import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  return handleMedia(request, "import", (await context.params).projectId);
}
