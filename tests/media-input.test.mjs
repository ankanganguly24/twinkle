import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeSourceFile,
  validateAudioFile,
  uploadSchema,
  validateSourceFile,
} from "../src/features/media/media-input.ts";

test("a camera recording with codec details can be reserved and uploaded as a source", async () => {
  for (const type of ["video/mp4", "video/webm"]) {
    const recorded = new File(["test footage"], "Twinkle take", {
      type: `${type}; codecs=vp9,opus`,
      lastModified: 144,
    });
    const file = normalizeSourceFile(recorded);
    assert.equal(file.type, type);
    assert.equal(file.name, recorded.name);
    assert.equal(file.lastModified, recorded.lastModified);
    assert.equal(await file.text(), await recorded.text());
    assert.equal(validateSourceFile(file), null);
    assert.equal(uploadSchema.safeParse({
      purpose: "source", type: file.type, name: file.name, size: file.size,
    }).success, true);
  }
});

test("source upload still rejects audio, empty videos and files over the limit", () => {
  const audio = new File(["audio"], "take.mp3", { type: "audio/mpeg" });
  assert.equal(normalizeSourceFile(audio), audio);
  assert.match(validateSourceFile(audio), /Choose an MP4/);
  assert.match(validateSourceFile({ name: "take.mov", size: 0, type: "video/quicktime" }), /isn’t empty/);
  assert.match(validateSourceFile({ name: "take.mov", size: 2 * 1024 * 1024, type: "video/quicktime" }, 1024 * 1024), /no larger than 1 MB/);
});

test("audio upload validation accepts MP3 and WAV and rejects unsafe inputs", () => {
  assert.equal(validateAudioFile({ name: "calm.mp3", size: 100, type: "audio/mpeg" }), null);
  assert.equal(validateAudioFile({ name: "effect.wav", size: 100, type: "audio/wav" }), null);
  assert.match(validateAudioFile({ name: "clip.mp4", size: 100, type: "video/mp4" }), /Choose an MP3 or WAV/);
  assert.match(validateAudioFile({ name: "empty.mp3", size: 0, type: "audio/mpeg" }), /isn’t empty/);
  assert.match(validateAudioFile({ name: "large.wav", size: 2 * 1024 * 1024, type: "audio/wav" }, 1024 * 1024), /no larger than 1 MB/);
});
