import { z } from "zod";

export const feedbackReasons = ["Topic", "Hook", "Format", "Audience fit"] as const;

const reaction = z.enum(["love", "skip", "used"]);
const reason = z.enum(feedbackReasons).optional();

export const feedbackInputSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("daily"),
    id: z.iso.datetime(),
    reaction,
    reason,
  }),
  z.strictObject({
    kind: z.literal("youtube"),
    id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
    title: z.string().trim().min(1).max(300),
    reaction,
    reason,
  }),
]);

const feedbackItemSchema = z.object({
  kind: z.enum(["daily", "youtube"]),
  id: z.string().min(1).max(40),
  title: z.string().min(1).max(300),
  reaction,
  reason,
  at: z.iso.datetime(),
});

export const feedbackListSchema = z.array(feedbackItemSchema).max(60);
export type FeedbackInput = z.infer<typeof feedbackInputSchema>;
export type FeedbackItem = z.infer<typeof feedbackItemSchema>;

export function rememberFeedback(items: FeedbackItem[], entry: FeedbackItem) {
  return [
    entry,
    ...items.filter(item => item.kind !== entry.kind || item.id !== entry.id ||
      (item.reaction === "used") !== (entry.reaction === "used")),
  ].slice(0, 60);
}

export function preferenceContext(items: FeedbackItem[]) {
  return items.slice(0, 12).map(({ kind, title, reaction, reason }) => ({
    kind, title, reaction, reason,
  }));
}
