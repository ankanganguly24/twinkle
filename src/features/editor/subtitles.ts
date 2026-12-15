import { z } from "zod";
import { fail, type Track } from "./schema";
export function parseSubtitles(data: unknown, total: number) {
  const { content, language } = z
    .strictObject({
      content: z.string().min(1).max(60000),
      language: z.string().min(1).max(60),
    })
    .parse(data);
  const blocks = content
    .trim()
    .replaceAll("\r", "")
    .split(/\n\s*\n/);
  if (blocks[0].startsWith("WEBVTT")) blocks.shift();
  const cues: Track["cues"] = [],
    issues: string[] = [];
  function time(s: string) {
    const m = /^(?:(\d{2}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(s);
    return m
      ? Number(m[1] ?? 0) * 3600000 +
          Number(m[2]) * 60000 +
          Number(m[3]) * 1000 +
          Number(m[4])
      : -1;
  }
  for (const [i, b] of blocks.entries()) {
    const lines = b.split("\n");
    if (!lines[0].includes("-->")) lines.shift();
    const [a, end] = (lines.shift() ?? "").split(/\s+-->\s+/);
    const startMs = time(a),
      endMs = time((end ?? "").split(/\s/)[0]),
      text = lines.join("\n").trim();
    if (
      startMs < (cues.at(-1)?.endMs ?? 0) ||
      endMs <= startMs ||
      endMs > total ||
      !text ||
      text.length > 500
    ) {
      issues.push("Check cue " + (i + 1));
      continue;
    }
    cues.push({ id: "cue-" + i, startMs, endMs, text });
  }
  if (cues.length > 500) fail("Too many cues.", 413);
  if (!cues.length && !issues.length) fail("No cues.");
  return { track: { language, cues }, issues };
}
export function subtitles(t: Track, vtt: boolean) {
  const stamp = (n: number) =>
    new Date(n)
      .toISOString()
      .slice(11, 23)
      .replace(".", vtt ? "." : ",");
  return (
    (vtt ? "WEBVTT\n\n" : "") +
    t.cues
      .filter((c) => c.visible !== false)
      .map((c, i) =>
        [i + 1, stamp(c.startMs) + " --> " + stamp(c.endMs), c.text].join("\n"),
      )
      .join("\n\n") +
    "\n"
  );
}
