import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export async function GET(request: NextRequest) {
  return handleMedia(request, "capabilities");
}
