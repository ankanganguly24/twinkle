import test from "node:test";
import assert from "node:assert/strict";
import { captionPresets } from "../src/features/editor/caption-presets.ts";
import { timedCaptionAss } from "../src/features/editor/caption-ass.ts";

const cue = { id: "one", text: "Keep moving", startMs: 0, endMs: 1500, words: [
  { text: "Keep", startMs: 0, endMs: 400 }, { text: "moving", startMs: 450, endMs: 1500 },
] };
const preset = (id) => {
  const found = captionPresets.find(item => item.id === id);
  assert.ok(found);
  return { ...found.settings, preset: id };
};

test("center spotlight burns a larger active word into the video", () => {
  const ass = timedCaptionAss([{ ...cue, style: preset("spotlight") }], 720, 1280);
  assert.match(ass, /\\an5/);
  assert.match(ass, /\\c&H61FFDE&\\fs125\}Keep/);
  assert.match(ass, /\\c&H61FFDE&\\fs125\}moving/);
});

test("gradient, alternating placement, and scroll survive export", () => {
  const gradient = timedCaptionAss([{ ...cue, style: preset("gradient") }], 720, 1280);
  assert.match(gradient, /&H61FFDE&/);
  assert.match(gradient, /&HFFE975&/);
  const cues = [0, 1500, 3000].map(startMs => ({
    ...cue, startMs, endMs: startMs + 1500, words: undefined, style: preset("roaming-plain"),
  }));
  const roaming = timedCaptionAss(cues, 720, 1280);
  assert.deepEqual([...roaming.matchAll(/\\an(\d)/g)].map(match => match[1]), ["5", "2", "8"]);
  const scroll = timedCaptionAss([{ ...cue, style: preset("scroll") }], 720, 1280);
  assert.match(scroll, /\\move\(295,640,425,640\)/);
});
