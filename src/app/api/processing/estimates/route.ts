import type { NextRequest } from "next/server";
import { handleMedia } from "@/features/media/media-routes";

export async function POST(request: NextRequest) {
  return handleMedia(request, "estimate");
}
