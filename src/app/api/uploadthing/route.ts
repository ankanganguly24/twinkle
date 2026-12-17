import { createRouteHandler } from "uploadthing/next";
import { mediaRouter } from "@/features/media/upload-router";

export const maxDuration = 120;
export const { GET, POST } = createRouteHandler({ router: mediaRouter });
