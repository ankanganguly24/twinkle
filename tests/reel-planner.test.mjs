import test from "node:test";
import assert from "node:assert/strict";
import {
  countReelTopics,
  getReelPlan,
  parseFilmingSetup,
} from "../src/features/studio/reel-planner.ts";

import { filmNowResponseSchema } from "../src/features/ideas/ideas-schema.ts";
import { isQuickSilentSetup, quickFilmPlan } from "../src/features/studio/quick-film-plan.ts";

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

test("chair, ten seconds and no speech produce one sourced silent take", () => {
  for (const text of [
    "am just sitting in the chair have 10 secs i cannot speak",
    "I’m seated. I have ten seconds and can’t talk.",
  ]) {
    const setup = parseFilmingSetup(text, "Talking head");
    assert.equal(setup.seconds, 10);
    assert.equal(setup.seated, true);
    assert.equal(isQuickSilentSetup(setup), true);
    const plan = quickFilmPlan("Lifestyle", setup);
    assert.equal(plan.recordingSeconds, 10);
    assert.equal(plan.shots.length, 1);
    assert.equal(filmNowResponseSchema.parse({ plan, poweredByAI: false }).plan.recordingSeconds, 10);
    assert.match(plan.shots[0], /stay in your chair.*10-second.*audio muted/i);
    assert.equal(plan.payoff, "When I stand up, I’ll write my first task.");
    assert.match(plan.source.url, /^https:/);
  }
  assert.equal(isQuickSilentSetup(parseFilmingSetup("10 minutes, cannot speak", "Talking head")), false);
  assert.equal(isQuickSilentSetup(parseFilmingSetup("10 seconds", "Talking head")), false);
});
