import type { NextRequest } from "next/server";
import { handleProject } from "@/features/projects/project-routes";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> },
) {
  return handleProject(request, "duplicate", (await context.params).projectId);
}
