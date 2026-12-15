import type { NextRequest } from "next/server";
import { handleProject } from "@/features/projects/project-routes";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  return handleProject(request, "get", (await context.params).projectId);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  return handleProject(request, "patch", (await context.params).projectId);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  return handleProject(request, "delete", (await context.params).projectId);
}
