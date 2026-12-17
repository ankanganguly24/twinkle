import test from "node:test";
import assert from "node:assert/strict";
import {
  discoveryIdeasSchema,
  filmNowInputSchema,
  ideaSearchInputSchema,
  youtubeIdeaSchema,
} from "../src/features/ideas/ideas-schema.ts";
import { getTrendOrder } from "../src/features/ideas/trend-order.ts";
import { localDiscoveryIdeas } from "../src/features/ideas/discovery-skill.ts";

test("the discovery skill produces three distinct, filmable concepts without external sources", () => {
  const brief = "A simple gym bag UGC demo from my chair";
  const profile = { niche: "Fitness", format: "Silent vlog", language: "Hinglish" };
  const plans = discoveryIdeasSchema.parse(localDiscoveryIdeas(brief, profile, { silent: true, seated: true, existing: false, seconds: 10, ugc: true }));
  assert.equal(plans.length, 3);
  for (const idea of plans) {
    assert.ok(idea.title.includes(brief));
    assert.match(idea.script, /On-screen text.*\b(?:karo|change)\b/);
    assert.match(idea.shots[0], /stay seated/);
    assert.match(idea.shots[1], /same clip/);
    assert.ok(!("source" in idea));
  }
  assert.equal(discoveryIdeasSchema.safeParse([plans[0], plans[0], plans[2]]).success, false);
});

test("Film Now accepts bounded local, adapted and daily plans", () => {
  assert.deepEqual(filmNowInputSchema.parse({}), {
    readOnly: false,
    setup: "",
    action: "new",
    index: 0,
    alternate: false,
    useAI: false,
  });
  assert.equal(
    filmNowInputSchema.safeParse({ action: "adapt" }).success,
    false,
  );
  assert.equal(
    filmNowInputSchema.safeParse({ index: 3 }).success,
    false,
  );
  assert.equal(
    filmNowInputSchema.safeParse({ setup: "x".repeat(501) }).success,
    false,
  );
  assert.equal(
    filmNowInputSchema.safeParse({ useAI: true, unexpected: "field" }).success,
    false,
  );
});

test("YouTube candidates require an 11-character video ID", () => {
  const candidate = {
    id: "abcdefghijk",
    title: "A short video",
    description: "",
    channel: "Creator",
    thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
    url: "https://www.youtube.com/shorts/abcdefghijk",
  };
  assert.equal(youtubeIdeaSchema.safeParse(candidate).success, true);
  assert.equal(
    youtubeIdeaSchema.safeParse({ ...candidate, id: "bad" }).success,
    false,
  );
});

test("search accepts hashtags and punctuation and rejects control characters", () => {
  assert.deepEqual(ideaSearchInputSchema.parse({ q: "  #squat, beginner’s guide  " }), {
    days: "30",
    region: "global",
    minViews: "1000",
    q: "#squat, beginner’s guide",
  });
  assert.equal(ideaSearchInputSchema.safeParse({ q: "squat\u0000" }).success, false);
  assert.equal(ideaSearchInputSchema.safeParse({ q: "x".repeat(301) }).success, false);
  assert.equal(ideaSearchInputSchema.safeParse({ days: "365", region: "invalid", minViews: "-1" }).success, false);
  assert.equal(ideaSearchInputSchema.safeParse({ days: "90", region: "IN", minViews: "10000" }).success, true);
});

test("decision ranking picks one winner, returns at most ten existing candidates, and rejects partial or unknown choices", () => {
  const candidates = Array.from({ length: 13 }, (_, index) => index + 1);
  const probabilities = Object.fromEntries(candidates.map(candidate => [
    `video_${candidate}`, candidate === 13 ? 0.5 : candidate / 156,
  ]));
  const result = { answers: { best: { type: "choice", choice: "video_13", probabilities } } };
  assert.deepEqual(getTrendOrder(candidates, result), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
  assert.equal(getTrendOrder(candidates, { ...result, truncated: true }), null);
  assert.equal(getTrendOrder(candidates, { answers: { best: { ...result.answers.best, choice: "unknown" } } }), null);
  assert.equal(getTrendOrder(candidates, { answers: { best: { ...result.answers.best, probabilities: { video_13: 1 } } } }), null);
});
