import { z } from "zod";

export const trendResultLimit = 10;

const decisionSchema = z.object({
  truncated: z.literal(false).optional(),
  answers: z.object({
    best: z.object({
      type: z.literal("choice"),
      choice: z.string(),
      probabilities: z.record(z.string(), z.number().min(0).max(1)),
    }),
  }),
});

export function getTrendOrder<T>(
  candidates: readonly T[],
  outcome: unknown,
): T[] | null {
  const result = decisionSchema.safeParse(outcome);
  if (!result.success) return null;

  const { choice, probabilities } = result.data.answers.best;
  const options = candidates.map((candidate, index) => ({
    candidate,
    key: `video_${index + 1}`,
  }));
  if (
    options.length === 0 ||
    Object.keys(probabilities).length !== options.length ||
    !options.some(({ key }) => key === choice) ||
    options.some(({ key }) => !Object.hasOwn(probabilities, key))
  ) return null;

  const bestScore = Math.max(...options.map(({ key }) => probabilities[key]));
  if (bestScore === 0 || probabilities[choice] < bestScore) return null;
  return options
    .sort((a, b) =>
      (probabilities[b.key] - probabilities[a.key]) ||
      Number(b.key === choice) - Number(a.key === choice),
    )
    .slice(0, trendResultLimit)
    .map(({ candidate }) => candidate);
}
