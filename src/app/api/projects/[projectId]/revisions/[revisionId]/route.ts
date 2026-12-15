import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; revisionId: string }> },
) {
  const params = await context.params;
  return editor(request, "revisions", {
    projectId: params.projectId,
    item: params.revisionId,
  });
}
