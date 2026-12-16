import type { NextRequest } from "next/server";
import { handleIdeaSearch } from "@/features/ideas/idea-routes";

export async function GET(request: NextRequest) {
  return handleIdeaSearch(request);
}
