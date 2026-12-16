import test from "node:test";
import assert from "node:assert/strict";
import { planSpeechZooms } from "../src/features/editor/speech-effects.ts";

const edit = {
  clips: [{ id: "clip-a", assetId: "media-a", startMs: 0, endMs: 20_000 }],
  elements: [],
  mix: {},
  framing: { ratio: "9:16", mode: "fit", safeArea: true },
  tracks: [{ id: "captions", language: "en", cues: [
    { id: "cue-a", text: "Why is this so important?", startMs: 1_000, endMs: 3_000,
      words: [{ text: "Why", startMs: 1_000, endMs: 1_300 }] },
  ] }],
};

test("auto zoom presets create distinct, bounded non-destructive timeline effects", () => {
  const subtle = planSpeechZooms(edit, "subtle");
  const dynamic = planSpeechZooms(edit, "dynamic");
  assert.equal(subtle.length, 1);
  assert.equal(dynamic.length, 1);
  assert.equal(subtle[0].style?.size, 108);
  assert.equal(dynamic[0].style?.size, 120);
  assert.equal(subtle[0].startMs, 1_000);
  assert.ok(dynamic[0].endMs <= 20_000);
});
