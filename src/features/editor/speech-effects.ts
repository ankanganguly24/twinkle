import type { Edit } from "./schema";

const zoomPresets = {
  subtle: { scale: 1.08, durationMs: 2100, cooldownMs: 7000 },
  punch: { scale: 1.2, durationMs: 1500, cooldownMs: 5000 },
  rhythmic: { scale: 1.14, durationMs: 1100, cooldownMs: 3800 },
  cinematic: { scale: 1.1, durationMs: 2800, cooldownMs: 9000 },
  dynamic: { scale: 1.2, durationMs: 950, cooldownMs: 4200 },
} as const;

export function planSpeechZooms(edit: Edit, preset: keyof typeof zoomPresets = "punch"): Edit["elements"] {
  const treatment = zoomPresets[preset];
  const total = edit.clips.reduce((sum, clip) => sum + clip.endMs - clip.startMs, 0);
  const candidates = edit.tracks.find(track => track.cues.some(cue => cue.words?.length))?.cues ?? [];
  const choices = candidates.filter(cue => cue.visible !== false && cue.words?.length && cue.endMs - cue.startMs >= 650)
    .map(cue => ({ cue, score: (/[?!]/.test(cue.text) ? 3 : 0) + (/\d/.test(cue.text) ? 2 : 0) + (cue.words?.length ?? 0) / 10 }))
    .sort((a, b) => b.score - a.score || a.cue.startMs - b.cue.startMs);
  const windows: Edit["elements"] = [];
  for (const { cue } of choices) {
    if (windows.some(effect => Math.abs(effect.startMs - cue.startMs) < treatment.cooldownMs)) continue;
    windows.push({ id: `speech-zoom-${windows.length + 1}`, kind: "zoom",
      startMs: cue.startMs, endMs: Math.min(cue.endMs, cue.startMs + treatment.durationMs, total), enabled: true,
      style: { preset: `zoom-${preset}`, size: Math.round(treatment.scale * 100) } });
    if (windows.length === 4) break;
  }
  return windows;
}

export function openingHook(edit: Edit) {
  const opening = edit.tracks.flatMap(track => track.cues)
    .filter(cue => cue.visible !== false && cue.startMs < 8000)
    .sort((a, b) => a.startMs - b.startMs);
  const phrase = opening.find(cue => /[?!]/.test(cue.text)) ?? opening.find(cue => cue.text.trim().split(/\s+/).length >= 3) ?? opening[0];
  return phrase?.text.trim().split(/\s+/).slice(0, 9).join(" ").slice(0, 90);
}
