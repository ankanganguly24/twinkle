export const captionModes = ["line", "word", "highlight"] as const;
export type CaptionMode = (typeof captionModes)[number];

type Caption = {
  text: string;
  mode?: CaptionMode;
  words?: { text: string; startMs: number; endMs: number }[];
};

export function captionDisplay(cue: Caption, timeMs: number) {
  if (!cue.mode || cue.mode === "line" || !cue.words?.length)
    return [{ text: cue.text, highlight: false }];
  const active = cue.words.findIndex(word => word.startMs <= timeMs && timeMs < word.endMs);
  if (cue.mode === "word")
    return active < 0 ? [] : [{ text: cue.words[active].text, highlight: false }];
  return cue.words.map((word, index) => ({ text: word.text, highlight: index === active }));
}
