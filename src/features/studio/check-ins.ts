import { z } from "zod";

const day = z.iso.date();
export const activitySchema = z.strictObject({
  currentStreak: z.int().nonnegative(),
  bestStreak: z.int().nonnegative(),
  lastCheckIn: day,
  checkInDates: z.array(day).max(90),
  timeZone: z.string().max(64),
});
export type DailyActivity = z.infer<typeof activitySchema>;
export const checkInInput = z.strictObject({
  timeZone: z.string().min(1).max(64).refine(value => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; }
    catch { return false; }
  }),
});

function dateKey(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function updateCheckIn(previous: DailyActivity | null, now: Date, requestedZone: string): DailyActivity {
  const timeZone = previous?.timeZone ?? requestedZone;
  const today = dateKey(now, timeZone);
  if (previous && previous.lastCheckIn >= today) return previous;
  const consecutive = previous && Date.parse(today) - Date.parse(previous.lastCheckIn) === 86_400_000;
  const currentStreak = consecutive ? previous.currentStreak + 1 : 1;
  return {
    timeZone,
    currentStreak,
    lastCheckIn: today,
    bestStreak: Math.max(previous?.bestStreak ?? 0, currentStreak),
    checkInDates: [...(previous?.checkInDates ?? []), today].slice(-90),
  };
}

export function lastSevenDays(activity: DailyActivity) {
  const format = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
  const checked = new Set(activity.checkInDates);
  const today = Date.parse(activity.lastCheckIn);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today - (6 - index) * 86_400_000);
    const key = date.toISOString().slice(0, 10);
    return { key, label: format.format(date), checkedIn: checked.has(key) };
  });
}
