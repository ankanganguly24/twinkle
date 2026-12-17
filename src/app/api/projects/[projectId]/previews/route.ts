import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export const maxDuration = 300;
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return editor(request, "previews", { projectId: params.projectId });
}
