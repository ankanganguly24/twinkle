import test from "node:test";
import assert from "node:assert/strict";
import { profileSchema } from "../src/features/account/profile.ts";
import {
  references,
  searchReferences,
} from "../src/features/studio/references.ts";

test("creator context accepts old profiles and bounds new fields", () => {
  const profile = { name: "Mira", niche: "Travel", format: "Talking head", language: "English" };
  assert.equal(profileSchema.safeParse(profile).success, true);
  assert.equal(profileSchema.safeParse({ ...profile, experience: "Solo travel", audience: "First-time travelers" }).success, true);
  assert.equal(profileSchema.safeParse({ ...profile, audience: "x".repeat(241) }).success, false);
  assert.equal(profileSchema.safeParse({ ...profile, experience: true }).success, false);
});

test("reference search uses the reviewed library and handles no matches", () => {
  assert.ok(
    searchReferences("", "Travel").every((item) => item.niche === "Travel"),
  );
  assert.deepEqual(
    searchReferences("squat", "Travel").map((item) => item.id),
    ["bodyweight-squat"],
  );
  assert.equal(searchReferences("no matching phrase", "Fitness").length, 0);
  assert.equal(
    new Set(references.map((item) => item.id)).size,
    references.length,
  );
  for (const item of references) {
    assert.match(item.url, /^https:\/\//);
    assert.ok(item.date && item.source && item.takeaway && item.shots.length);
    assert.equal("views" in item, false);
    assert.equal("likes" in item, false);
  }
});
