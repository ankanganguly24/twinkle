import type { NextRequest } from "next/server";
import { handleProject } from "@/features/projects/project-routes";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ folderId: string }> },
) {
  return handleProject(request, "patchFolder", (await context.params).folderId);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ folderId: string }> },
) {
  return handleProject(
    request,
    "deleteFolder",
    (await context.params).folderId,
  );
}
