import { z } from "zod";

const ideaTitle = z.string().trim().min(1).max(120);
const ideaText = z.string().trim().min(1).max(700);

export const filmNowInputSchema = z
  .strictObject({
    readOnly: z.boolean().default(false),
    setup: z.string().trim().max(500).default(""),
    action: z.enum(["new", "adapt", "daily"]).default("new"),
    index: z.number().int().min(0).max(2).default(0),
    alternate: z.boolean().default(false),
    useAI: z.boolean().default(false),
    currentIdea: z
      .strictObject({
        title: ideaTitle,
        script: ideaText,
        shots: z.array(z.string().trim().min(1).max(240)).min(1).max(4),
      })
      .optional(),
  })
  .superRefine((value, context) => {
    if (value.action === "adapt" && !value.currentIdea) {
      context.addIssue({
        code: "custom",
        message: "An idea is required when adapting.",
        path: ["currentIdea"],
      });
    }
  });

const shot = z.string().trim().min(1).max(240);

export const ideaPlanSchema = z.strictObject({
  title: ideaTitle,
  script: ideaText,
  hook: ideaText.optional(),
  payoff: ideaText.optional(),
  shots: z.array(shot).min(2).max(4),
  why: z.string().trim().min(1).max(1000),
});

export const discoveryIdeaSchema = ideaPlanSchema.extend({ hook: ideaText, payoff: ideaText });
export const discoveryIdeasSchema = z.array(discoveryIdeaSchema).length(3)
  .refine(ideas => new Set(ideas.map(idea => idea.title.toLowerCase())).size === ideas.length);
export type DiscoveryIdea = z.infer<typeof discoveryIdeaSchema>;

const planSourceSchema = z.strictObject({
  title: z.string().trim().min(1).max(300),
  url: z.string().url().max(2048),
  supports: z.string().trim().min(1).max(500),
});

export const filmNowResponseSchema = z.object({
  plan: ideaPlanSchema.extend({
    source: planSourceSchema.optional(),
    recordingSeconds: z.int().min(1).max(30).optional(),
    shots: z.array(shot).min(1).max(4),
  }).passthrough().refine(plan => plan.recordingSeconds ? plan.shots.length === 1 : plan.shots.length >= 2, {
    path: ["shots"],
    message: "A timed one-take plan needs one shot. Other plans need at least two.",
  }),
  poweredByAI: z.boolean(),
  mode: z.enum(["spoken", "quiet", "existing"]).optional(),
  nextIdeaAt: z.iso.datetime().optional(),
  feedbackId: z.iso.datetime().optional(),
  evidence: z.array(z.lazy(() => youtubeIdeaSchema)).max(3).optional(),
  message: z.string().max(240).optional(),
});

export const youtubeIdeaSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().max(1000),
  channel: z.string().trim().min(1).max(200),
  publishedAt: z.string().datetime().optional(),
  viewCount: z.number().int().nonnegative().optional(),
  likeCount: z.number().int().nonnegative().optional(),
  commentCount: z.number().int().nonnegative().optional(),
  thumbnailUrl: z.string().url(),
  url: z.string().url(),
});

export const ideasSearchResponseSchema = z.strictObject({
  youtube: z.array(youtubeIdeaSchema).max(10),
  ideas: discoveryIdeasSchema.optional(),
  ranking: z.enum(["perplexity", "youtube"]),
  youtubeAvailable: z.boolean(),
  message: z.string().max(240).optional(),
});

export type IdeaPlan = z.infer<typeof ideaPlanSchema>;
export type YouTubeIdea = z.infer<typeof youtubeIdeaSchema>;

export const ideaSearchInputSchema = z.strictObject({
  days: z.enum(["7", "30", "90"]).default("30"),
  region: z.enum(["global", "IN", "US", "GB", "CA", "AU"]).default("global"),
  minViews: z.enum(["0", "1000", "10000", "100000"]).default("1000"),
  q: z.string().max(300)
    .refine(value => !/\p{Cc}/u.test(value), "Use a single line without control characters.")
    .transform(value => value.trim())
    .optional()
    .default(""),
});

export type IdeaSearchInput = z.infer<typeof ideaSearchInputSchema>;
