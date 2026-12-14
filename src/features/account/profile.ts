import { z } from "zod";
export const niches = ["Fitness", "Lifestyle", "Travel", "Learning"] as const;
export const formats = [
  "Talking head",
  "Silent vlog",
  "A bit of both",
] as const;
export const languages = ["English", "Hinglish"] as const;
export const profileSchema = z.strictObject({
  name: z.string().trim().min(1).max(48),
  niche: z.enum(niches),
  format: z.enum(formats),
  language: z.enum(languages),
});
export type Profile = z.infer<typeof profileSchema>;
