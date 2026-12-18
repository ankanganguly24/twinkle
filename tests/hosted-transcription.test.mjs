import test from "node:test";
import assert from "node:assert/strict";
import { parseHostedTranscript } from "../src/features/editor/hosted-transcription-result.ts";

test("hosted captions retain timestamps, bound overlap and never invent timing", () => {
  assert.deepEqual(parseHostedTranscript({ language: "en", text: "Hello world", words: [
    { word: "world", start: 0.9, end: 2.2 },
    { word: "Hello", start: 0.2, end: 1.0 },
  ] }, 2000), { language: "en", words: [
    { text: "Hello", startMs: 200, endMs: 1000 },
    { text: "world", startMs: 1000, endMs: 2000 },
  ] });
  assert.equal(parseHostedTranscript({ text: "No timestamps" }, 2000), null);
  assert.deepEqual(parseHostedTranscript({ text: "", words: [] }, 2000), { language: "und", words: [] });
  assert.throws(() => parseHostedTranscript({ text: "invalid", words: [{ word: "invalid", start: -1, end: 1 }] }, 2000));
});
