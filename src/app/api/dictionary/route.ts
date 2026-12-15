import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function GET(request: NextRequest) {
  return editor(request, "dictionary", {});
}
export async function PUT(request: NextRequest) {
  return editor(request, "dictionary", {});
}
