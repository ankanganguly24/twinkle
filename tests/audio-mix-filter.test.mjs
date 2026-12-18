import test from "node:test";
import assert from "node:assert/strict";
import { sumAudioInputs } from "../src/features/editor/audio-mix-filter.ts";

test("audio mix uses filters supported on the deployed Linux FFmpeg", () => {
  assert.equal(sumAudioInputs(["[voice]"], "out"), "[voice]anull[out]");
  assert.equal(sumAudioInputs(["[voice]", "[music]"], "out"), "[voice][music]amix=inputs=2:duration=first:dropout_transition=0,volume=2[out]");
  assert.throws(() => sumAudioInputs([], "out"));
});
