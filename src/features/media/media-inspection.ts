import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { path as bundledProbePath } from "@ffprobe-installer/ffprobe";

const execute = promisify(execFile);
const probeSchema = z.object({
  format: z.object({
    duration: z.string().optional(),
    format_name: z.string(),
  }),
  streams: z.array(
    z.object({
      codec_type: z.string(),
      width: z.number().optional(),
      height: z.number().optional(),
    }),
  ),
});

export async function inspectMediaFile(
  path: string,
  type: string,
  purpose: "source" | "audio" | "image",
) {
  const { stdout } = await execute(
    process.env.FFPROBE_PATH || bundledProbePath,
    [
      "-v",
      "error",
      "-protocol_whitelist",
      "file",
      "-format_whitelist",
      "mov,matroska,webm,mp3,wav,png_pipe,jpeg_pipe,gif",
      "-show_entries",
      "format=duration,format_name:stream=codec_type,width,height",
      "-of",
      "json",
      path,
    ],
    { timeout: 20000, maxBuffer: 1024 * 1024 },
  );
  const probe = probeSchema.parse(JSON.parse(stdout));
  const durationMs =
    purpose === "image"
      ? 1000
      : Math.round(Number(probe.format.duration) * 1000);
  const video = probe.streams.find((stream) => stream.codec_type === "video");
  const audio = probe.streams.some((stream) => stream.codec_type === "audio");
  const formats = probe.format.format_name.split(",");
  const expected =
    type === "image/png"
      ? "png_pipe"
      : type === "image/jpeg"
        ? "jpeg_pipe"
        : type === "image/gif"
          ? "gif"
          : type === "video/mp4" || type === "video/quicktime"
            ? "mov"
            : type === "video/webm"
              ? "webm"
              : type === "audio/mpeg"
                ? "mp3"
                : "wav";
  if (
    !formats.includes(expected) ||
    !Number.isFinite(durationMs) ||
    durationMs < 1 ||
    durationMs > 180000 ||
    (purpose === "audio" ? !audio : !video) ||
    (video &&
      (!video.width ||
        !video.height ||
        video.width > 8192 ||
        video.height > 8192))
  )
    throw new Error("Unsupported media.");
  return {
    durationMs,
    ...(video ? { width: video.width, height: video.height } : {}),
  };
}
