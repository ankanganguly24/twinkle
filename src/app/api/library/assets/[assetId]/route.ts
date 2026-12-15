import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ assetId: string }> },
) {
  const params = await context.params;
  return editor(request, "library", { item: params.assetId });
}
