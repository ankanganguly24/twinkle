import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ styleId: string }> },
) {
  const params = await context.params;
  return editor(request, "styles", { item: params.styleId });
}
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ styleId: string }> },
) {
  const params = await context.params;
  return editor(request, "styles", { item: params.styleId });
}
