import type { NextRequest } from "next/server";
import { handleInspiration } from "@/features/ideas/idea-routes";

export async function POST(request: NextRequest) {
  return handleInspiration(request);
}
