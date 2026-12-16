import test from "node:test";
import assert from "node:assert/strict";
import { checkInInput, lastSevenDays, updateCheckIn } from "../src/features/studio/check-ins.ts";

test("check-ins keep the first account timezone and count one visit per day", () => {
  const first = updateCheckIn(null, new Date("2026-12-17T18:29:00Z"), "Asia/Kolkata");
  assert.equal(first.lastCheckIn, "2026-12-17");
  const second = updateCheckIn(first, new Date("2026-12-17T18:31:00Z"), "America/Los_Angeles");
  assert.equal(second.lastCheckIn, "2026-12-18");
  assert.equal(second.currentStreak, 2);
  assert.equal(updateCheckIn(second, new Date("2026-12-18T12:00:00Z"), "UTC"), second);
  assert.equal(lastSevenDays(second).filter(day => day.checkedIn).length, 2);
  const later = updateCheckIn(second, new Date("2026-12-20T12:00:00Z"), "UTC");
  assert.equal(later.currentStreak, 1);
  assert.equal(later.bestStreak, 2);
  assert.equal(checkInInput.safeParse({ timeZone: "invalid" }).success, false);
});

test("a daylight saving transition preserves consecutive calendar days", () => {
  const first = updateCheckIn(null, new Date("2026-03-08T04:30:00Z"), "America/New_York");
  const second = updateCheckIn(first, new Date("2026-03-09T03:30:00Z"), "America/New_York");
  assert.equal(first.lastCheckIn, "2026-03-07");
  assert.equal(second.lastCheckIn, "2026-03-08");
  assert.equal(second.currentStreak, 2);
});
