import type { NextRequest } from "next/server";
import { editor } from "@/features/editor/routes";
export async function GET(request: NextRequest) {
  return editor(request, "brand-kits", {});
}
export async function POST(request: NextRequest) {
  return editor(request, "brand-kits", {});
}
