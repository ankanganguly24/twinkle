import type { NextRequest } from "next/server";
import { handleIdeaSearch } from "@/features/ideas/idea-routes";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  return handleIdeaSearch(request);
}
