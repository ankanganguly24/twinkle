import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; exportId: string }> },
) {
  const params = await context.params;
  return editor(request, "exports", {
    projectId: params.projectId,
    item: params.exportId,
  });
}
