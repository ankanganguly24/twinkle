import test from "node:test";
import assert from "node:assert/strict";
import {
  filmNowInputSchema,
  ideaSearchInputSchema,
  inspirationInputSchema,
  inspirationSchema,
  youtubeIdeaSchema,
} from "../src/features/ideas/ideas-schema.ts";
import { getTrendOrder } from "../src/features/ideas/trend-order.ts";
import { createLocalInspiration } from "../src/features/ideas/local-inspiration.ts";
import { normalizeInspirationSource } from "../src/features/ideas/source-links.ts";

test("Film Now accepts bounded local and adapted plans only", () => {
  assert.deepEqual(filmNowInputSchema.parse({}), {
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

test("inspiration requires explicit consent and bounded creator notes", () => {
  const value = {
    sourceUrl: "https://www.youtube.com/shorts/abcdefghijk",
    creatorNotes: "Question, two angle changes, then one tip.",
    consent: true,
  };
  assert.equal(inspirationInputSchema.safeParse(value).success, true);
  assert.equal(
    inspirationInputSchema.safeParse({ ...value, consent: false }).success,
    false,
  );
  assert.equal(
    inspirationInputSchema.safeParse({ ...value, creatorNotes: "short" }).success,
    false,
  );
});

test("inspiration URLs allow only supported HTTPS YouTube videos and Reels", () => {
  assert.deepEqual(
    normalizeInspirationSource("https://youtube.com/shorts/abcdefghijk?si=tracking"),
    {
      platform: "youtube",
      canonicalUrl: "https://www.youtube.com/shorts/abcdefghijk",
    },
  );
  assert.deepEqual(
    normalizeInspirationSource("https://www.instagram.com/reel/ABC_123/?igsh=x"),
    {
      platform: "instagram",
      canonicalUrl: "https://www.instagram.com/reel/ABC_123/",
    },
  );
  for (const url of [
    "http://www.youtube.com/shorts/abcdefghijk",
    "https://youtube.com.evil.example/shorts/abcdefghijk",
    "https://youtube.com/watch?v=abcdefghijk&v=abcdefghijl",
    "https://user@youtube.com/shorts/abcdefghijk",
    "https://www.instagram.com/p/ABC_123/",
  ]) {
    assert.equal(normalizeInspirationSource(url), null, url);
  }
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
    q: "#squat, beginner’s guide",
  });
  assert.equal(ideaSearchInputSchema.safeParse({ q: "squat\u0000" }).success, false);
  assert.equal(ideaSearchInputSchema.safeParse({ q: "x".repeat(121) }).success, false);
});

test("local inspiration uses notes for a silent brief without including raw notes", () => {
  const draft = createLocalInspiration(
    { niche: "Fitness", format: "Silent vlog", language: "English" },
    "Ask a question, use quick jump cuts, and keep this private phrase out of the script.",
  );
  assert.equal(inspirationSchema.safeParse(draft).success, true);
  assert.match(draft.hook, /\?$/);
  assert.match(draft.shots[0], /on screen/);
  assert.match(draft.shots[1], /two short views/);
  assert.doesNotMatch(JSON.stringify(draft), /private phrase|voiceover/);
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
