import test from "node:test";
import assert from "node:assert/strict";
import { openRouterModels } from "../src/lib/openrouter-models.ts";

test("chat uses paid models on separate providers and keeps backups after an override", () => {
  const defaults = ["openai/gpt-4.1", "google/gemini-2.5-flash-lite", "openai/gpt-4.1-mini"];
  assert.deepEqual(openRouterModels(), defaults);
  assert.deepEqual(openRouterModels("   "), defaults);
  assert.deepEqual(openRouterModels(" openai/gpt-4.1-mini "), [defaults[2], defaults[0], defaults[1]]);
  assert.deepEqual(openRouterModels("custom/model"), ["custom/model", defaults[0], defaults[1]]);
});
