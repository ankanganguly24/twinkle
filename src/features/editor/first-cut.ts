import { z } from "zod";
import { fastFitnessTip, type CutDecision } from "./auto-edit-schema";
import { draft, validate, fail, word, type Edit, type Track } from "./schema";

const speechRange = z.object({ startMs: z.int().nonnegative(), endMs: z.int().positive() });
export const analysisSchema = z.object({
  language: z.string(),
  words: z.array(word).max(2000),
  speechAnalysisVersion: z.literal(1).optional(),
  speech: z.array(speechRange).max(500).optional(),
  fillers: z.array(word).max(200).optional(),
  silences: z.array(z.object({ startMs: z.int().nonnegative(), endMs: z.int().positive() })).max(500).optional(),
});
export type Analysis = z.infer<typeof analysisSchema>;

export function suggestFirstCut({ words, silences }: Analysis) {
  const cuts: Omit<CutDecision, "id" | "active">[] = [];
  const token = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (let i = 1; i < words.length; i++) {
    const prior = words[i - 1], next = words[i];
    if (next.startMs - prior.endMs >= 750) {
      const start = prior.endMs + 120, end = next.startMs - 160;
      const silence = silences?.find(range => range.startMs < end && range.endMs > start);
      if (silence) {
        const startMs = Math.max(start, silence.startMs + 40);
        const endMs = Math.min(end, silence.endMs - 40);
        if (endMs - startMs >= 350) cuts.push({ startMs, endMs, kind: "pause", confidence: "high" });
      }
    }
    const repeated = words.slice(i, i + 4);
    const earlier = words.slice(Math.max(0, i - 4), i);
    if (i >= 4 && repeated.length === 4 && next.startMs - prior.endMs <= 1200 &&
        earlier.every((w, j) => token(w.text) && token(w.text) === token(repeated[j].text))) {
      cuts.push({ startMs: earlier[0].startMs, endMs: next.startMs, kind: "retake", confidence: "medium" });
    }
  }
  // Keep the strongest proposal when a retake and a pause overlap.
  const result: CutDecision[] = [];
  for (const cut of cuts.sort((a, b) => Number(b.kind === "retake") - Number(a.kind === "retake") || a.startMs - b.startMs)) {
    if (result.some(r => cut.startMs < r.endMs && r.startMs < cut.endMs)) continue;
    result.push({ ...cut, id: `cut-${result.length + 1}`, active: true });
    if (result.length === 24) break;
  }
  return result.sort((a, b) => a.startMs - b.startMs);
}

export function activeRanges(assetId: string, durationMs: number, cuts: CutDecision[]): Edit["clips"] {
  const clips: Edit["clips"] = [];
  let startMs = 0;
  for (const cut of cuts.filter(c => !c.active)) {
    if (cut.startMs < startMs || cut.endMs <= cut.startMs || cut.endMs >= durationMs)
      fail("Invalid cut timing.");
    if (cut.startMs > startMs) clips.push({ id: `range-${startMs}`, assetId, startMs, endMs: cut.startMs });
    startMs = cut.endMs;
  }
  if (startMs < durationMs) clips.push({ id: `range-${startMs}`, assetId, startMs, endMs: durationMs });
  return clips;
}

function sourceCaptions(words: Analysis["words"], clips: Edit["clips"]): Track["cues"] {
  const cues: Track["cues"] = [];
  let offset = 0;
  for (const clip of clips) {
    const kept = words.filter(w => w.startMs >= clip.startMs && w.endMs <= clip.endMs && w.endMs > w.startMs);
    for (let i = 0; i < kept.length; i += 4) {
      const source = kept.slice(i, i + 4);
      const group = source.map(w => ({ ...w, startMs: w.startMs - clip.startMs + offset, endMs: w.endMs - clip.startMs + offset }));
      cues.push({
        id: `word-${source[0].startMs}`, startMs: group[0].startMs,
        endMs: group[group.length - 1].endMs, text: group.map(w => w.text).join(" "), words: group,
      });
    }
    offset += clip.endMs - clip.startMs;
  }
  return cues;
}

export function assembleFirstCut(assetId: string, durationMs: number, analysis: Analysis, bank: CutDecision[], selected: string[], selection: "ai" | "conservative") {
  if (!analysis.words.length) fail("No speech was found in this clip.", 422);
  const cuts = bank.filter(c => c.endMs < durationMs).map(c => ({ ...c, active: !selected.includes(c.id) }));
  const clips = activeRanges(assetId, durationMs, cuts);
  const cues = sourceCaptions(analysis.words, clips);
  if (!cues.length) fail("No speech remains in this edit.", 422);
  const startMs = cues[0].startMs, endMs = Math.min(cues[0].endMs, startMs + 1200);
  return validate(draft.parse({
    clips,
    firstCut: {
      template: fastFitnessTip.id, version: fastFitnessTip.version, assetId, durationMs, cuts, selection,
    },
    tracks: [{ id: "auto-first-cut", language: analysis.language, cues, style: { font: "Inter", bold: true, size: 48, position: "bottom" } }],
    elements: [{ id: "auto-zoom", kind: "zoom", startMs, endMs, enabled: false }],
  }));
}

export function setFirstCutActive(edit: Edit, cutId: string, active: boolean, analysis: Analysis) {
  const plan = edit.firstCut;
  if (!plan) return fail("This edit has no first cut.", 409);
  const cut = plan.cuts.find(item => item.id === cutId);
  if (!cut) return fail("Cut not found.", 404);
  if (cut.active === active) return edit;
  const expected = activeRanges(plan.assetId, plan.durationMs, plan.cuts);
  if (edit.clips.length !== expected.length || edit.clips.some((clip, i) =>
    clip.assetId !== expected[i].assetId || clip.startMs !== expected[i].startMs || clip.endMs !== expected[i].endMs))
    return fail("Restore the first-cut revision before changing these cut decisions.", 409);
  const at = expected.reduce((n, clip) => n + Math.max(0, Math.min(cut.startMs, clip.endMs) - clip.startMs), 0);
  const length = cut.endMs - cut.startMs;
  const end = at + length;
  const map = (ms: number) => active ? (ms >= at ? ms + length : ms) : (ms <= at ? ms : Math.max(at, ms - length));
  const timing = <T extends { startMs: number; endMs: number }>(item: T): T => ({
    ...item, startMs: map(item.startMs), endMs: active && item.endMs === at ? at : map(item.endMs),
  });
  for (const track of edit.tracks) {
    if (track.cues.some(cue => active ? cue.startMs < at && cue.endMs > at : cue.startMs < end && cue.endMs > at &&
          !(cue.startMs >= at && cue.endMs <= end && cue.id.startsWith("word-"))))
      return fail("A caption spans this cut. Adjust that caption or restore the previous revision first.", 409);
    track.cues = track.cues.map(cue => ({
      ...timing(cue), ...(cue.words && { words: cue.words.map(timing) }),
    })).filter(cue => cue.endMs > cue.startMs);
    if (active && track.id === "auto-first-cut") {
      const added = sourceCaptions(analysis.words, [{ id: "restored", assetId: plan.assetId, startMs: cut.startMs, endMs: cut.endMs }]);
      track.cues.push(...added.map(cue => ({
        ...cue, startMs: cue.startMs + at, endMs: cue.endMs + at,
        ...(cue.words && { words: cue.words.map(w => ({ ...w, startMs: w.startMs + at, endMs: w.endMs + at })) }),
      })));
      track.cues.sort((a, b) => a.startMs - b.startMs);
    }
  }
  if (plan.brollSlot) {
    const slot = timing(plan.brollSlot);
    if (slot.endMs > slot.startMs) plan.brollSlot = slot;
    else delete plan.brollSlot;
  }
  edit.elements = edit.elements.map(timing).filter(effect => effect.endMs > effect.startMs);
  if (edit.thumbnail?.frameMs !== undefined) {
    const frameMs = map(edit.thumbnail.frameMs);
    if (!active && edit.thumbnail.frameMs >= at && edit.thumbnail.frameMs < end) delete edit.thumbnail;
    else edit.thumbnail.frameMs = frameMs;
  }
  cut.active = active;
  edit.clips = activeRanges(plan.assetId, plan.durationMs, plan.cuts);
  return validate(draft.parse(edit));
}
