import test from "node:test";
import assert from "node:assert/strict";
import {
  countReelTopics,
  getReelPlan,
  parseFilmingSetup,
} from "../src/features/studio/reel-planner.ts";

test("plans match each saved creator focus", () => {
  const setup = parseFilmingSetup(
    "I’m sitting on a chair and have five minutes.",
    "Talking head",
  );
  assert.equal(setup.seated, true);
  assert.equal(setup.minutes, 5);
  assert.match(getReelPlan("Travel", 0, setup).title, /packed.*trip/);
  assert.match(getReelPlan("Fitness", 0, setup).title, /gym/);
  for (const niche of ["Fitness", "Travel", "Lifestyle", "Learning"]) {
    const titles = Array.from(
      { length: countReelTopics(niche) },
      (_, i) => getReelPlan(niche, i, setup).title,
    );
    assert.equal(new Set(titles).size, titles.length);
  }
});

test("adaptation keeps the topic and changes the setup", () => {
  const setup = parseFilmingSetup(
    "At home, seated, with two minutes. Too loud to record.",
    "Talking head",
  );
  assert.deepEqual(setup, {
    minutes: 2,
    seated: true,
    silent: true,
    existing: false,
    indoors: true,
  });
  const plan = getReelPlan("Travel", 0, setup);
  const adapted = getReelPlan("Travel", 0, setup, true);
  assert.equal(plan.title, adapted.title);
  assert.notDeepEqual(plan.shots, adapted.shots);
  assert.match(adapted.shots[0], /on screen/);
  assert.doesNotMatch(adapted.shots.join(" "), /voiceover/);
  assert.equal(plan.scriptLabel, "Words for the screen");
  assert.notEqual(getReelPlan("Travel", 1, setup).title, plan.title);
});

test("sources are shown only for guidance with a supporting reference", () => {
  const setup = parseFilmingSetup("I already have clips", "Talking head");
  assert.equal(setup.existing, true);
  assert.equal(getReelPlan("Travel", 0, setup).source, undefined);
  assert.match(
    getReelPlan("Fitness", 1, setup).source.url,
    /^https:\/\/www\.acefitness\.org\//,
  );
});
