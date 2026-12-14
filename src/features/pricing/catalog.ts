import { z } from "zod";
export const features = [
  {
    id: "ideas",
    label: "Topic research",
    detail: "A sourced idea and a hook for your niche.",
    price: 49,
  },
  {
    id: "guide",
    label: "Shot direction",
    detail: "A scene list with camera angles and timing.",
    price: 39,
  },
  {
    id: "cut",
    label: "Smart cuts",
    detail: "Trim pauses and assemble the strongest takes.",
    price: 69,
  },
  {
    id: "captions",
    label: "Captions",
    detail: "Timed subtitles in English or Hinglish.",
    price: 29,
  },
  {
    id: "motion",
    label: "Motion titles",
    detail: "Animate key words, photos and milestones.",
    price: 79,
  },
  {
    id: "sound",
    label: "Sound mix",
    detail: "Music and accents balanced against your voice.",
    price: 59,
  },
] as const;
export const plans = [
  { name: "Single", uses: 1, discount: 0 },
  { name: "Weekly", uses: 4, discount: 15 },
  { name: "Daily", uses: 30, discount: 35 },
] as const;
const ids = features.map((item) => item.id);
export type FeatureId = (typeof ids)[number];
export const selectionSchema = z.strictObject({
  plan: z.enum(plans.map((p) => p.name)),
  items: z
    .array(z.enum(ids))
    .min(1)
    .max(ids.length)
    .refine((a) => new Set(a).size === a.length),
});
export function quote(input: z.infer<typeof selectionSchema>) {
  const { plan, items } = selectionSchema.parse(input);
  const tier = plans.find((p) => p.name === plan)!;
  const unit = features
    .filter((f) => items.includes(f.id))
    .reduce((sum, f) => sum + f.price, 0);
  return {
    amount: Math.round((unit * tier.uses * (100 - tier.discount)) / 100),
    currency: "INR",
    uses: tier.uses,
  };
}
