import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; trackId: string }> },
) {
  const params = await context.params;
  return editor(request, "captions", {
    projectId: params.projectId,
    item: params.trackId,
  });
}
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; trackId: string }> },
) {
  const params = await context.params;
  return editor(request, "captions", {
    projectId: params.projectId,
    item: params.trackId,
  });
}
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ projectId: string; trackId: string }> },
) {
  const params = await context.params;
  return editor(request, "captions", {
    projectId: params.projectId,
    item: params.trackId,
  });
}
