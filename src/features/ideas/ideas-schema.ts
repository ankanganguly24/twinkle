import { z } from "zod";

const ideaTitle = z.string().trim().min(1).max(120);
const ideaText = z.string().trim().min(1).max(700);

export const filmNowInputSchema = z
  .strictObject({
    setup: z.string().trim().max(500).default(""),
    action: z.enum(["new", "adapt"]).default("new"),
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

export const ideaPlanSchema = z.strictObject({
  title: ideaTitle,
  script: ideaText,
  shots: z.array(z.string().trim().min(1).max(240)).min(2).max(4),
  why: z.string().trim().min(1).max(500),
});

export const inspirationInputSchema = z.strictObject({
  sourceUrl: z.string().trim().url().max(2048),
  creatorNotes: z.string().trim().min(10).max(1000),
  consent: z.literal(true),
});

export const inspirationSchema = z.strictObject({
  hook: ideaText,
  structure: z.array(z.string().trim().min(1).max(240)).min(2).max(4),
  originalAngle: ideaText,
  title: ideaTitle,
  script: ideaText,
  shots: z.array(z.string().trim().min(1).max(240)).min(2).max(4),
});

const planSourceSchema = z.strictObject({
  title: z.string().trim().min(1).max(300),
  url: z.string().url().max(2048),
  supports: z.string().trim().min(1).max(500),
});

export const filmNowResponseSchema = z.object({
  plan: ideaPlanSchema.extend({ source: planSourceSchema.optional() }).passthrough(),
  poweredByAI: z.boolean(),
  message: z.string().max(240).optional(),
});

export const youtubeIdeaSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().max(1000),
  channel: z.string().trim().min(1).max(200),
  publishedAt: z.string().datetime().optional(),
  thumbnailUrl: z.string().url(),
  url: z.string().url(),
});

export const ideasSearchResponseSchema = z.strictObject({
  youtube: z.array(youtubeIdeaSchema).max(10),
  ranking: z.enum(["perplexity", "youtube"]),
  youtubeAvailable: z.boolean(),
  message: z.string().max(240).optional(),
});

export const inspirationResponseSchema = z.strictObject({
  sourceUrl: z.string().url(),
  platform: z.enum(["youtube", "instagram"]),
  analysis: inspirationSchema,
  inspectedVideo: z.literal(false),
  poweredByAI: z.boolean(),
});

export type IdeaPlan = z.infer<typeof ideaPlanSchema>;
export type Inspiration = z.infer<typeof inspirationSchema>;
export type YouTubeIdea = z.infer<typeof youtubeIdeaSchema>;

export const ideaSearchInputSchema = z.strictObject({
  q: z.string().max(120)
    .refine(value => !/\p{Cc}/u.test(value), "Use a single line without control characters.")
    .transform(value => value.trim())
    .optional()
    .default(""),
});
