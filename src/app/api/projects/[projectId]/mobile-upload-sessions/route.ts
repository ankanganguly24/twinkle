import type { NextRequest } from "next/server";
import { handleMobile } from "@/features/media/mobile-routes";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return handleMobile(request, "create", params.projectId);
}
