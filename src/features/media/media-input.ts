import { z } from "zod";

export const MAX_BYTES = 256 * 1024 * 1024;
export const MAX_IMPORT_BYTES = 32 * 1024 * 1024;
export const videoTypes = ["video/mp4", "video/quicktime", "video/webm"] as const;
export const audioTypes = ["audio/mpeg", "audio/wav"] as const;
export const mimeSchema = z.enum([
  ...videoTypes,
  "audio/mpeg",
  "audio/wav",
  "image/png",
  "image/jpeg",
  "image/gif",
]);
export const uploadSchema = z.strictObject({
  size: z.number().int().positive().max(MAX_BYTES),
  type: mimeSchema,
  purpose: z.enum(["source", "audio", "image"]),
  name: z.string().trim().min(1).max(160),
}).refine((file) => file.purpose === "source"
  ? file.type.startsWith("video/")
  : file.type.startsWith(file.purpose + "/"),
);

export function validateSourceFile(file: { name: string; size: number; type: string }, maxBytes = MAX_BYTES) {
  if (!videoTypes.some((type) => type === file.type))
    return "Choose an MP4, MOV or WebM video.";
  if (!file.name.trim() || file.name.trim().length > 160)
    return "Use a file name between 1 and 160 characters.";
  if (!Number.isSafeInteger(file.size) || file.size < 1)
    return "Choose a video file that isn’t empty.";
  if (file.size > maxBytes)
    return `Choose a video no larger than ${maxBytes / (1024 * 1024)} MB.`;
  return null;
}

export function validateAudioFile(file: { name: string; size: number; type: string }, maxBytes = MAX_BYTES) {
  if (!audioTypes.some((type) => type === file.type)) return "Choose an MP3 or WAV audio file.";
  if (!file.name.trim() || file.name.trim().length > 160) return "Use a file name between 1 and 160 characters.";
  if (!Number.isSafeInteger(file.size) || file.size < 1) return "Choose an audio file that isn’t empty.";
  if (file.size > maxBytes) return `Choose an audio file no larger than ${maxBytes / (1024 * 1024)} MB.`;
  return null;
}

export function normalizeSourceFile(file: File): File {
  const type = file.type.split(";", 1)[0].trim().toLowerCase();
  const videoType = videoTypes.find((value) => value === type);
  if (!videoType || file.type === videoType) return file;
  return new File([file], file.name, { type: videoType, lastModified: file.lastModified });
}
