import type { Edit } from "./schema";

type Range = { startMs: number; endMs: number };
type SpokenWord = Range & { text: string; confidence?: number };
type SourceSpeech = { words: SpokenWord[]; speech?: Range[]; fillers?: SpokenWord[] };
export type SpeechToggles = { fillers: boolean; pauses: boolean };
type Cut = Range & { kind: "filler" | "pause" };

export function isFillerWord(text: string) {
  return /^(u+m+|u+h+|e+r+m*|h+m{2,}|a+h+|e+h+)$/.test(text.toLowerCase().replace(/^[\s.,!?…“”"'‘’]+|[\s.,!?…“”"'‘’]+$/g, ""));
}

const overlaps = (a: Range, b: Range) => a.startMs < b.endMs && b.startMs < a.endMs;

function fillersFor(analysis: SourceSpeech): Cut[] {
  const words = [...analysis.words].sort((a, b) => a.startMs - b.startMs);
  const lexical = words.filter(word => !isFillerWord(word.text));
  const result: Cut[] = [];
  for (const word of words) {
    if (isFillerWord(word.text) && (word.confidence ?? 1) >= .55 &&
        !lexical.some(other => overlaps(word, other)))
      result.push({ startMs: word.startMs, endMs: word.endMs, kind: "filler" });
  }
  for (const word of analysis.fillers ?? []) {
    if (!isFillerWord(word.text) || (word.confidence ?? 0) < .36) continue;
    const candidates = (analysis.speech ?? []).filter(region => overlaps(word, region)).map(region => ({
      startMs: Math.max(word.startMs, region.startMs),
      endMs: Math.min(word.endMs, region.endMs),
      kind: "filler" as const,
    })).sort((a, b) => (b.endMs - b.startMs) - (a.endMs - a.startMs));
    const best = candidates[0];
    if (best && best.endMs - best.startMs >= 90 &&
        !lexical.some(other => (other.confidence ?? 1) >= .35 && overlaps(best, other)) &&
        !result.some(other => overlaps(best, other)))
      result.push(best);
  }
  return result;
}

function pausesFor(analysis: SourceSpeech): Cut[] {
  const speech = [...(analysis.speech ?? [])].sort((a, b) => a.startMs - b.startMs);
  return speech.slice(1).flatMap((next, i) => {
    const previous = speech[i];
    if (next.startMs - previous.endMs < 450) return [];
    const cut = { startMs: previous.endMs + 100, endMs: next.startMs - 110, kind: "pause" as const };
    return analysis.words.some(word => (word.confidence ?? 1) >= .55 && overlaps(word, cut)) ? [] : [cut];
  });
}

export function applySpeechTiming(edit: Edit, transcripts: ReadonlyMap<string, SourceSpeech>, toggles: SpeechToggles) {
  const clips: Edit["clips"] = [];
  const cuts: Cut[] = [];
  const counts = { fillers: 0, pauses: 0, fillerCandidates: 0, pauseCandidates: 0 };
  let offset = 0;
  const detected = new Map<string, Cut[]>();
  for (const [id, analysis] of transcripts) {
    detected.set(id, [
      ...(toggles.fillers ? fillersFor(analysis) : []),
      ...(toggles.pauses ? pausesFor(analysis) : []),
    ].sort((a, b) => a.startMs - b.startMs));
  }
  for (const clip of edit.clips) {
    let start = clip.startMs;
    for (const cut of detected.get(clip.assetId) ?? []) {
      if (cut.startMs < clip.startMs || cut.endMs > clip.endMs) continue;
      if (cut.kind === "filler") counts.fillerCandidates++;
      else counts.pauseCandidates++;
      const length = cut.endMs - cut.startMs;
      if (cuts.length >= 24 || length < 60 || length > (cut.kind === "filler" ? 1500 : 180_000) ||
          cut.startMs < start || (cut.startMs > start && cut.startMs - start < 80) ||
          (cut.endMs < clip.endMs && clip.endMs - cut.endMs < 80)) continue;
      cuts.push({ ...cut, startMs: cut.startMs - clip.startMs + offset, endMs: cut.endMs - clip.startMs + offset });
      if (cut.kind === "filler") counts.fillers++;
      else counts.pauses++;
      if (cut.startMs > start) clips.push({ ...clip, id: crypto.randomUUID(), startMs: start, endMs: cut.startMs });
      start = cut.endMs;
    }
    if (start < clip.endMs) clips.push(start === clip.startMs ? clip : { ...clip, id: crypto.randomUUID(), startMs: start });
    offset += clip.endMs - clip.startMs;
  }
  if (!cuts.length || !clips.length || clips.length > 60) return { edit: null, ...counts };

  const map = (ms: number) => ms - cuts.reduce((sum, cut) => sum + Math.max(0, Math.min(ms, cut.endMs) - cut.startMs), 0);
  const timing = <T extends Range>(item: T): T => ({ ...item, startMs: map(item.startMs), endMs: map(item.endMs) });
  const tracks = edit.tracks.map(track => ({
    ...track,
    cues: track.cues.flatMap(cue => {
      const timed = timing(cue);
      if (timed.endMs <= timed.startMs) return [];
      if (!cue.words?.length || !cuts.some(cut => overlaps(cut, cue))) {
        return [{ ...timed, ...(cue.words && { words: cue.words.map(timing) }) }];
      }
      const words = cue.words.filter(word => !(isFillerWord(word.text) && cuts.some(cut => cut.kind === "filler" && overlaps(cut, word))))
        .map(timing).filter(word => word.endMs > word.startMs);
      return words.length ? [{ ...timed, words, text: words.map(word => word.text).join(" ") }] : [];
    }),
  }));
  const end = map(offset);
  const next = {
    ...edit, clips, tracks,
    mix: {
      ...edit.mix,
      ...(edit.mix.fadeInMs !== undefined && { fadeInMs: Math.min(edit.mix.fadeInMs, end) }),
      ...(edit.mix.fadeOutMs !== undefined && { fadeOutMs: Math.min(edit.mix.fadeOutMs, end) }),
    },
    elements: edit.elements.map(timing).filter(item => item.endMs > item.startMs),
  };
  delete next.firstCut;
  if (next.thumbnail?.frameMs !== undefined) next.thumbnail = { ...next.thumbnail, frameMs: Math.min(map(next.thumbnail.frameMs), end - 1) };
  return { edit: next, ...counts };
}
