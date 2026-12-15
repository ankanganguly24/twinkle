import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return editor(request, "edit", { projectId: params.projectId });
}
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return editor(request, "edit", { projectId: params.projectId });
}
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  const params = await context.params;
  return editor(request, "edit", { projectId: params.projectId });
}
