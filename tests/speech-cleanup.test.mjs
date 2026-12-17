import test from "node:test";
import assert from "node:assert/strict";
import { cutFillers, isFillerWord } from "../src/features/editor/filler-words.ts";
import { openingHook, openingHookFromSources } from "../src/features/editor/speech-effects.ts";

test("hook chooses a topic-specific line well after the greeting", () => {
  const cues = [
    { text: "Hey everyone! Welcome back.", startMs: 0, endMs: 2500 },
    { text: "Why do your heels lift during a squat?", startMs: 14000, endMs: 17800 },
    { text: "Start with a stance that keeps your heels planted during the squat.", startMs: 17900, endMs: 20000 },
  ];
  assert.equal(openingHook({ tracks: [{ cues }] }), cues[1].text);
  assert.equal(openingHook({ tracks: [{ cues: cues.slice(0, 1) }] }), undefined);
});

test("hook uses kept speech instead of stale captions or removed footage", () => {
  const edit = {
    clips: [{ assetId: "video", startMs: 5000, endMs: 9000 }],
    tracks: [{ cues: [{ text: "How do you grow your channel?", startMs: 0, endMs: 1800 }] }],
  };
  const transcripts = new Map([["video", [
    { text: "Burn fat fast!", startMs: 100, endMs: 1000 },
    { text: "Try", startMs: 5500, endMs: 5900 },
    { text: "this squat stance.", startMs: 6000, endMs: 7000 },
  ]]]);
  assert.equal(openingHookFromSources(edit, transcripts), "Try this squat stance.");
});

test("filler removal cuts source audio and video and retimes words and overlays", () => {
  const words = [
    { text: "Keep", startMs: 100, endMs: 420 },
    { text: "umm,", startMs: 520, endMs: 800 },
    { text: "your", startMs: 930, endMs: 1200 },
    { text: "heels", startMs: 1200, endMs: 1500 },
    { text: "planted", startMs: 1590, endMs: 1900 },
  ];
  const edit = {
    clips: [{ id: "original", assetId: "video", startMs: 0, endMs: 2000 }],
    tracks: [{ id: "captions", cues: [{ text: "Keep umm, your heels planted", startMs: 100, endMs: 1900, words }] }],
    elements: [{ startMs: 1200, endMs: 1900 }],
    mix: {},
  };
  const transcripts = new Map([["video", words]]);
  const changed = cutFillers(edit, transcripts);
  assert.deepEqual(changed.clips.map(({ startMs, endMs }) => [startMs, endMs]), [[0, 520], [800, 2000]]);
  assert.equal(changed.tracks[0].cues[0].text, "Keep your heels planted");
  assert.equal(changed.tracks[0].cues[0].words[1].startMs, 650);
  assert.deepEqual(changed.elements, [{ startMs: 920, endMs: 1620 }]);
  assert.equal(cutFillers(changed, transcripts), null);
  assert.equal(cutFillers(edit, new Map([["video", [{ ...words[1], confidence: 0.3 }]]])), null);
  assert.equal(isFillerWord("ahh!"), true);
  assert.equal(isFillerWord("like"), false);
  assert.equal(isFillerWord("ah-ha"), false);
});
