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
    ugc: false,
    sleeping: false,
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

test("sleeping creators who cannot talk get a quiet, sourced UGC demo", () => {
  const setup = parseFilmingSetup(
    "I am sleeping, I cannot talk, I want a UGC idea.",
    "Talking head",
  );
  assert.equal(setup.silent, true);
  assert.equal(setup.sleeping, true);
  assert.equal(setup.ugc, true);

  const plan = getReelPlan("Lifestyle", 0, setup);
  assert.match(plan.title, /no-talking UGC demo.*bedtime routine/i);
  assert.match(plan.scriptLabel, /screen/i);
  assert.match(plan.script, /Opening text/);
  assert.equal(plan.shots.length, 3);
  assert.match(plan.source.url, /^https:\/\/www\.nhlbi\.nih\.gov\//);
  assert.doesNotMatch(plan.shots.join(" "), /speak|voiceover|talk to camera/i);
});

test("every niche has a reviewed source for a silent UGC fallback", () => {
  const setup = parseFilmingSetup("silent UGC product demo", "Talking head");
  for (const niche of ["Fitness", "Travel", "Lifestyle", "Learning"]) {
    const plan = getReelPlan(niche, 0, setup);
    assert.ok(plan.source?.url.startsWith("https://"), niche);
    assert.equal(plan.shots.length, 3);
  }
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
