import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; revisionId: string }> },
) {
  const params = await context.params;
  return editor(request, "restore", {
    projectId: params.projectId,
    item: params.revisionId,
  });
}
