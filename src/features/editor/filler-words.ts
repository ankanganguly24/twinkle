import type { Edit } from "./schema";

type Range = { startMs: number; endMs: number };
type SpokenWord = Range & { text: string; confidence?: number };

export function isFillerWord(text: string) {
  return /^(u+m+|u+h+|e+rm+|h+m{2,}|a+h+|e+h+)$/.test(text.toLowerCase().replace(/^[\s.,!?…“”"'‘’]+|[\s.,!?…“”"'‘’]+$/g, ""));
}

export function cutFillers(edit: Edit, transcripts: ReadonlyMap<string, SpokenWord[]>) {
  const clips: Edit["clips"] = [];
  const cuts: Range[] = [];
  let offset = 0;
  for (const clip of edit.clips) {
    const words = [...(transcripts.get(clip.assetId) ?? [])].sort((a, b) => a.startMs - b.startMs);
    let start = clip.startMs;
    for (const [index, word] of words.entries()) {
      if (cuts.length >= 24) break;
      if (!isFillerWord(word.text) || (word.confidence ?? 1) < 0.55) continue;
      if (word.startMs < clip.startMs || word.endMs > clip.endMs || word.endMs - word.startMs < 60 ||
          word.endMs - word.startMs > 1500 || word.startMs < start ||
          (words[index - 1]?.endMs ?? 0) > word.startMs ||
          (words[index + 1]?.startMs ?? Infinity) < word.endMs) continue;
      if (word.startMs > start && word.startMs - start < 80) continue;
      if (word.endMs < clip.endMs && clip.endMs - word.endMs < 80) continue;
      cuts.push({ startMs: word.startMs - clip.startMs + offset, endMs: word.endMs - clip.startMs + offset });
      if (word.startMs > start) clips.push({ ...clip, id: crypto.randomUUID(), startMs: start, endMs: word.startMs });
      start = word.endMs;
    }
    if (start < clip.endMs) clips.push(start === clip.startMs ? clip : {
      ...clip, id: crypto.randomUUID(), startMs: start,
    });
    offset += clip.endMs - clip.startMs;
  }

  if (!cuts.length || !clips.length || clips.length > 60) return null;
  const map = (ms: number) => ms - cuts.reduce((sum, cut) =>
    sum + Math.max(0, Math.min(ms, cut.endMs) - cut.startMs), 0);
  const timing = <T extends Range>(item: T): T => ({ ...item, startMs: map(item.startMs), endMs: map(item.endMs) });
  const overlaps = (item: Range) => cuts.some(cut => cut.startMs < item.endMs && cut.endMs > item.startMs);
  const tracks = edit.tracks.map(track => ({
    ...track,
    cues: track.cues.flatMap(cue => {
      if (!overlaps(cue) || !cue.words?.length) {
        const timed = timing(cue);
        return timed.endMs > timed.startMs ? [{ ...timed, ...(cue.words && { words: cue.words.map(timing) }) }] : [];
      }
      const words = cue.words.filter(word => !(isFillerWord(word.text) && overlaps(word)))
        .map(timing).filter(word => word.endMs > word.startMs);
      if (!words.length) return [];
      return [{ ...timing(cue), words, text: words.map(word => word.text).join(" ") }];
    }),
  }));
  const end = map(offset);
  const next = {
    ...edit,
    clips,
    tracks,
    mix: {
      ...edit.mix,
      ...(edit.mix.fadeInMs !== undefined && { fadeInMs: Math.min(edit.mix.fadeInMs, end) }),
      ...(edit.mix.fadeOutMs !== undefined && { fadeOutMs: Math.min(edit.mix.fadeOutMs, end) }),
    },
    elements: edit.elements.map(timing).filter(item => item.endMs > item.startMs),
  };
  delete next.firstCut;
  if (next.thumbnail?.frameMs !== undefined) {
    const frameMs = map(next.thumbnail.frameMs);
    next.thumbnail = { ...next.thumbnail, frameMs: Math.min(frameMs, end - 1) };
  }
  return next;
}
