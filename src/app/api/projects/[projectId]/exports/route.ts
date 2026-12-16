import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export const maxDuration = 300;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return editor(request, "exports", { projectId: params.projectId });
}
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return editor(request, "exports", { projectId: params.projectId });
}
