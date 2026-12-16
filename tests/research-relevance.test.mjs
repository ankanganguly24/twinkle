import test from "node:test";
import assert from "node:assert/strict";
import { fitsResearchAudience, focusedSearchQuery, relevanceScore, selectResearchMatches } from "../src/features/ideas/research-relevance.ts";

test("high view counts cannot qualify unrelated references", () => {
  const search = "A morning habit for confidence and focus";
  const unrelated = [
    { id: "parachute", title: "I Made a MINI PARACHUTE… AND IT ACTUALLY WORKS!", description: "", viewCount: 78505775 },
    { id: "gift", title: "DIY EASY Christmas Gift Box Idea", description: "#morning #habit #confidence #focus", viewCount: 41015033 },
  ];
  const relevant = { id: "habits", title: "Morning habits for better focus", description: "A routine for building confidence", viewCount: 8500 };
  assert.deepEqual(selectResearchMatches([...unrelated, relevant], search).map(item => item.id), ["habits"]);
});

test("a broad topic overlap does not substitute for the requested angle", () => {
  assert.equal(relevanceScore("beginner gym anxiety", "Hardest Gym Workout", "Workout motivation"), 0);
  assert.ok(relevanceScore("beginner gym anxiety", "Nervous at the gym? A beginner guide") > 0);
  assert.equal(relevanceScore("car", "Cardboard paper crafts"), 0);
  assert.equal(relevanceScore("squat", "Easy breakfast ideas", "This is easy.\n\n#squat #fitness"), 0);
  assert.equal(relevanceScore("日本語", "日本語 lesson"), 3);
});

test("the compact retry removes conversational filler without dropping subject words", () => {
  assert.equal(focusedSearchQuery("I want inspiration for a gym session with a beginner who feels intimidated"),
    "gym session beginner intimidated");
});

test("child-directed content only qualifies when the brief calls for it", () => {
  assert.equal(fitsResearchAudience("morning routine", "JJ’s Morning Routine for Kids"), false);
  assert.equal(fitsResearchAudience("morning routine", "Morning routine", true), false);
  assert.equal(fitsResearchAudience("morning routine for children", "Morning routine for kids", true), true);
});

test("a daily source has to cover the complete focused topic", () => {
  const topic = "prepare night before morning routine";
  assert.equal(relevanceScore(topic, "Late night study and morning routine", "", true), 0);
  assert.ok(relevanceScore(topic, "Night routine and morning prep", "", true) > 0);
});
