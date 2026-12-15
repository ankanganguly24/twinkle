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
  experience: z.string().trim().max(240).optional(),
  audience: z.string().trim().max(240).optional(),
});
export type Profile = z.infer<typeof profileSchema>;

export const profilePatchSchema = profileSchema
  .partial()
  .refine((profile) => Object.keys(profile).length > 0);
export type ProfilePatch = z.infer<typeof profilePatchSchema>;

export const accountSchema = z.object({
  user: z.object({ uid: z.string(), email: z.email() }),
  profile: profileSchema.nullable(),
});
