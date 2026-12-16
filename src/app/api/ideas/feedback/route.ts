import type { NextRequest } from "next/server";
import { handleCreatorFeedback } from "@/features/ideas/idea-routes";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return handleCreatorFeedback(request);
}

export function POST(request: NextRequest) {
  return handleCreatorFeedback(request);
}

export function DELETE(request: NextRequest) {
  return handleCreatorFeedback(request);
}
