import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ brandKitId: string }> },
) {
  const params = await context.params;
  return editor(request, "brand-kits", { item: params.brandKitId });
}
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ brandKitId: string }> },
) {
  const params = await context.params;
  return editor(request, "brand-kits", { item: params.brandKitId });
}
