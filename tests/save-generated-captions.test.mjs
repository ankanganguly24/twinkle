import test from "node:test";
import assert from "node:assert/strict";
import { saveGeneratedCaptions } from "../src/features/editor/save-generated-captions.ts";

const timeline = (etag, assetId = "clip") => ({
  etag,
  edit: { clips: [{ assetId, startMs: 0, endMs: 5000 }] },
});

test("generated captions re-read and retry once after a concurrent revision", async () => {
  let reads = 0;
  const savedEtags = [];
  await saveGeneratedCaptions({
    assetId: "clip",
    durationMs: 5000,
    readRevision: async () => timeline(++reads === 1 ? '"2"' : '"3"'),
    saveTrack: async (etag) => {
      savedEtags.push(etag);
      if (savedEtags.length === 1) {
        const conflict = new Error("Stale revision.");
        conflict.status = 412;
        throw conflict;
      }
    },
    track: { cues: [{ text: "Hello" }] },
  });
  assert.deepEqual(savedEtags, ['"2"', '"3"']);
  assert.equal(reads, 2);
});

test("generated captions do not attach to a timeline that changed during analysis", async () => {
  let saveCalls = 0;
  await assert.rejects(saveGeneratedCaptions({
    assetId: "clip",
    durationMs: 5000,
    readRevision: async () => timeline('"4"', "different-clip"),
    saveTrack: async () => { saveCalls += 1; },
    track: { cues: [] },
  }), /timeline changed while captions were generating/);
  assert.equal(saveCalls, 0);
});
