import type { Edit, Track } from "./schema";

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

const greeting = /^(?:hey|hi|hello)(?:[ ,]+(?:everyone|guys|there|friends|folks))?[!.]?$/i;
const genericIntro = /^(?:hey|hi|hello)[ ,]+(?:everyone|guys|friends|folks)[, ]+|^(?:today (?:i(?:’|')m|we(?:’|')re) going to|in this video (?:i(?:’|')ll|we(?:’|')ll))\s+/i;
const vagueStart = /^(?:and|but|so|then|because|this|that|it|they)\b/i;
const stop = new Set("a an the of for from by with is are be to in at on as or i we you he she they me us your my our them it its and but so this that what here there can will do have".split(" "));

function rankedHooks(edit: Edit) {
  const timeline = edit.tracks.filter(track => track.cues.some(cue => cue.visible !== false))
    .sort((a, b) => Number(b.cues.some(cue => cue.words?.length)) - Number(a.cues.some(cue => cue.words?.length)))[0];
  if (!timeline) return [];
  const language = [...timeline.cues].sort((a, b) => a.startMs - b.startMs)
    .filter(cue => cue.visible !== false).slice(0, 2000)
    .map(cue => cue.text.trim()).join(" ");
  const terms = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(term => term.length > 2 && !stop.has(term));
  const frequency = new Map<string, number>();
  for (const term of terms(language)) frequency.set(term, (frequency.get(term) ?? 0) + 1);
  const pauses: string[] = [];
  let phrase = "";
  let previousEnd = 0;
  for (const cue of [...timeline.cues].sort((a, b) => a.startMs - b.startMs)) {
    if (cue.visible === false) continue;
    if (phrase && cue.startMs - previousEnd >= 450) {
      pauses.push(phrase);
      phrase = "";
    }
    phrase = (phrase + " " + cue.text).trim();
    previousEnd = cue.endMs;
  }
  if (phrase) pauses.push(phrase);
  const useful = [...new Set(pauses.flatMap(part => part.split(/(?<=[.!?])\s+/)))]
    .map(sentence => sentence.trim().replace(genericIntro, ""))
    .map(text => ({ text, terms: terms(text) }))
    .filter(({ text, terms: words }) => !greeting.test(text) && !/^(?:welcome back|thanks for watching|subscribe|good morning|good evening)\b/i.test(text) && words.length >= 2 &&
      text.length <= 90 && (/[.!?]$/.test(text) || words.length >= 4));
  const weighted = useful.map(({ text, terms: words }) => ({
    text,
    score: [...new Set(words)].reduce((sum, term) => sum + Math.min(2, (frequency.get(term) ?? 1) - 1), 0)
      + (/^(?:how|why|what|when|stop|start|try|use)\b/i.test(text) ? 2 : 0)
      + (/[?]/.test(text) ? 2 : 0) + (/\d/.test(text) ? 1 : 0)
      + Math.min(8, words.length) / 4 - (vagueStart.test(text) ? 4 : 0),
  }));
  return weighted.sort((a, b) => b.score - a.score).map(item => item.text).slice(0, 16);
}

export function openingHook(edit: Edit) {
  return rankedHooks(edit)[0];
}

export function hookResearch(edit: Edit, wordsByAsset: ReadonlyMap<string, NonNullable<Track["cues"][number]["words"]>>) {
  const cues: Track["cues"] = [];
  let offset = 0;
  for (const clip of edit.clips) {
    const words = wordsByAsset.get(clip.assetId) ?? [];
    for (const word of words) {
      if (word.startMs < clip.startMs || word.endMs > clip.endMs) continue;
      cues.push({
        id: `spoken-${cues.length}`,
        text: word.text,
        startMs: word.startMs - clip.startMs + offset,
        endMs: word.endMs - clip.startMs + offset,
      });
    }
    offset += clip.endMs - clip.startMs;
  }
  const speech = { ...edit, tracks: [{ id: "source-speech", language: "source", cues }] };
  return {
    candidates: cues.length ? rankedHooks(speech) : [],
    transcript: cues.map(cue => cue.text).join(" ").slice(0, 14_000),
  };
}

export function openingHookFromSources(edit: Edit, wordsByAsset: ReadonlyMap<string, NonNullable<Track["cues"][number]["words"]>>) {
  return hookResearch(edit, wordsByAsset).candidates[0];
}
