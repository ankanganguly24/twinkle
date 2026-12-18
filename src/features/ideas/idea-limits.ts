import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { projectStore } from "@/features/projects/project-store";
import { IdeaApiError } from "./idea-routes-error";

type Provider = "openrouter" | "youtube" | "transcription";

const limits: Record<Provider, { userMinute: number; userDay: number; globalDay: number }> = {
  openrouter: { userMinute: 5, userDay: 10, globalDay: 40 },
  youtube: { userMinute: 6, userDay: 10, globalDay: 70 },
  transcription: { userMinute: 3, userDay: 8, globalDay: 20 },
};

const counterSchema = z.object({
  minuteKey: z.number().int().optional(),
  minuteCount: z.number().int().nonnegative().default(0),
  dayKey: z.string().optional(),
  dayCount: z.number().int().nonnegative().default(0),
});

export async function consumeIdeaProviderRequest(
  uid: string,
  provider: Provider,
) {
  const db = projectStore();
  const now = Date.now();
  const minuteKey = Math.floor(now / 60_000);
  const dayKey = new Date(now).toISOString().slice(0, 10);
  const config = limits[provider];
  const userId = createHash("sha256").update(uid).digest("hex");
  const userRef = db.collection("ideaRateLimits").doc(`${provider}_${userId}`);
  const globalRef = db.collection("ideaRateLimits").doc(`${provider}_global`);

  await db.runTransaction(async (transaction) => {
    const [userSnapshot, globalSnapshot] = await Promise.all([
      transaction.get(userRef),
      transaction.get(globalRef),
    ]);
    const user = counterSchema.parse(userSnapshot.data() ?? {});
    const global = counterSchema.parse(globalSnapshot.data() ?? {});
    const userMinuteCount =
      user.minuteKey === minuteKey ? user.minuteCount : 0;
    const userDayCount = user.dayKey === dayKey ? user.dayCount : 0;
    const globalDayCount =
      global.dayKey === dayKey ? global.dayCount : 0;

    if (
      userMinuteCount >= config.userMinute ||
      userDayCount >= config.userDay ||
      globalDayCount >= config.globalDay
    ) {
      throw new IdeaApiError(429, "Idea provider limit reached. Try again later.");
    }

    transaction.set(userRef, {
      minuteKey,
      minuteCount: userMinuteCount + 1,
      dayKey,
      dayCount: userDayCount + 1,
    });
    transaction.set(globalRef, {
      dayKey,
      dayCount: globalDayCount + 1,
    });
  });
}
