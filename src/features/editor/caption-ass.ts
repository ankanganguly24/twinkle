import { captionDisplay } from "./caption-display";
import type { Track } from "./schema";

type Cue = Track["cues"][number];

function timestamp(ms: number) {
  const ticks = Math.round(ms / 10);
  const seconds = Math.floor(ticks / 100);
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}.${String(ticks % 100).padStart(2, "0")}`;
}

function assColor(hex: string) {
  return `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`;
}

function assText(value: string) {
  // Prevent subtitle text from introducing ASS override tags or line escapes.
  return value.replaceAll("\\", "＼").replaceAll("{", "｛").replaceAll("}", "｝").replace(/\r?\n/g, "\\N");
}

export function timedCaptionAss(cues: Cue[], width: number, height: number) {
  const events: string[] = [];
  for (const cue of cues) {
    const style = cue.style;
    const position = style?.position === "top" ? 8 : style?.position === "center" ? 5 : 2;
    const margin = Math.round(height * (position === 8 ? 0.10 : 0.15));
    const color = style?.color ? assColor(style.color) : "&HFFFFFF&";
    const highlight = style?.highlight ? assColor(style.highlight) : "&H2D52FE&";
    const mode = style?.mode;
    const bounds = new Set([cue.startMs, cue.endMs]);
    for (const word of cue.words ?? []) {
      if (word.startMs > cue.startMs && word.startMs < cue.endMs) bounds.add(word.startMs);
      if (word.endMs > cue.startMs && word.endMs < cue.endMs) bounds.add(word.endMs);
    }
    const times = [...bounds].sort((a, b) => a - b);
    for (let i = 0; i < times.length - 1; i++) {
      if (timestamp(times[i]) === timestamp(times[i + 1])) continue;
      const words = captionDisplay({ ...cue, mode }, times[i]);
      if (!words.length) continue;
      const line = words.map(word => word.highlight
        ? `{\\c${highlight}}${assText(word.text)}{\\c${color}}` : assText(word.text)).join(" ");
      const animation = style?.animation === "fade"
        ? "\\fad(140,80)"
        : style?.animation === "pop"
          ? "\\fscx88\\fscy88\\t(0,160,\\fscx100\\fscy100)"
          : "";
      const preset = style?.preset;
      const presetTags = preset === "punchy" || preset === "headline"
        ? "\\bord3\\shad1"
        : preset === "paper"
          ? "\\bord2\\shad0"
          : preset === "editorial"
            ? "\\bord1\\shad0"
            : preset === "karaoke"
              ? "\\bord2\\shad1"
              : "\\bord2\\shad0";
      const tags = `{\\an${position}\\fn${style?.font ?? "Inter"}\\fs${style?.size ?? Math.round(height / 24)}\\b${style?.bold ? 1 : 0}\\c${color}${presetTags}${animation}}`;
      events.push(`Dialogue: 0,${timestamp(times[i])},${timestamp(times[i + 1])},Base,,0,0,${margin},,${tags}${line}`);
    }
  }
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Base,Inter,40,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,24,24,30,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join("\n")}
`;
}
