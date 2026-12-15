import type { NextRequest } from "next/server";
import { handleProject } from "@/features/projects/project-routes";

export async function GET(request: NextRequest) {
  return handleProject(request, "folders");
}

export async function POST(request: NextRequest) {
  return handleProject(request, "createFolder");
}
