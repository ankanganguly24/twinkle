import type { NextRequest } from "next/server";
import { handleFilmNow } from "@/features/ideas/idea-routes";

export async function POST(request: NextRequest) {
  return handleFilmNow(request);
}
