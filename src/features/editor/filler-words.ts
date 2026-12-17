import type { Edit } from "./schema";
import { applySpeechTiming } from "./speech-timing.ts";
export { isFillerWord } from "./speech-timing.ts";

export function cutFillers(edit: Edit, transcripts: ReadonlyMap<string, { text: string; startMs: number; endMs: number; confidence?: number }[]>) {
  const analyses = new Map([...transcripts].map(([id, words]) => [id, { words }]));
  return applySpeechTiming(edit, analyses, { fillers: true, pauses: false }).edit;
}
