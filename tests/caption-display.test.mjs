import { test } from "node:test";
import assert from "node:assert/strict";
import { captionDisplay } from "../src/features/editor/caption-display.ts";

const cue = {
  text: "Stay steady.",
  words: [
    { text: "Stay", startMs: 0, endMs: 250 },
    { text: "steady.", startMs: 300, endMs: 700 },
  ],
};

test("word mode shows only the active word and clears between words", () => {
  const word = { ...cue, mode: "word" };
  assert.deepEqual(captionDisplay(word, 249), [{ text: "Stay", highlight: false }]);
  assert.deepEqual(captionDisplay(word, 250), []);
  assert.deepEqual(captionDisplay(word, 300), [{ text: "steady.", highlight: false }]);
});

test("highlight mode keeps the line and moves emphasis with the voice", () => {
  const highlighted = { ...cue, mode: "highlight" };
  assert.deepEqual(captionDisplay(highlighted, 300), [
    { text: "Stay", highlight: false },
    { text: "steady.", highlight: true },
  ]);
  assert.equal(captionDisplay(highlighted, 250).some(word => word.highlight), false);
  assert.deepEqual(captionDisplay({ text: cue.text, mode: "highlight" }, 300),
    [{ text: cue.text, highlight: false }]);
});
