import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return editor(request, "mix", { projectId: params.projectId });
}
