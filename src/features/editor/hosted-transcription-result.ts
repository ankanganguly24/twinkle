import { z } from "zod";
import type { word } from "./schema";

const responseSchema = z.object({
  language: z.string().max(120).optional(),
  text: z.string().max(20_000),
  words: z.array(z.object({ word: z.string().trim().min(1).max(120), start: z.number().nonnegative(), end: z.number().nonnegative() })).max(2000).optional(),
});

export function parseHostedTranscript(value: unknown, durationMs: number) {
  const parsed = responseSchema.parse(value);
  if (parsed.text.trim() && !parsed.words?.length) return null;
  const words: z.infer<typeof word>[] = [];
  for (const entry of [...(parsed.words ?? [])].sort((a, b) => a.start - b.start)) {
    const startMs = Math.max(Math.round(entry.start * 1000), words.at(-1)?.endMs ?? 0);
    const endMs = Math.min(durationMs, Math.round(entry.end * 1000));
    if (endMs > startMs) words.push({ text: entry.word, startMs, endMs });
  }
  if (parsed.text.trim() && !words.length) return null;
  return { language: parsed.language ?? "und", words };
}
