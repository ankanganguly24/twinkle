import { z } from "zod";
import { captionPresetIds } from "./caption-presets";
import { captionModes } from "./caption-display";

export const fastFitnessTip = {
  id: "fast-fitness-tip",
  version: 1,
  name: "Fast Fitness Tip",
  sample: "/squat-demo.mp4",
} as const;

export const cutDecision = z.strictObject({
  id: z.string().regex(/^cut-\d+$/),
  startMs: z.int().min(0).max(180000),
  endMs: z.int().positive().max(180000),
  kind: z.enum(["pause", "retake"]),
  active: z.boolean(), // Active source ranges play in the edit.
  confidence: z.enum(["high", "medium"]),
});
export const firstCut = z.strictObject({
  template: z.literal(fastFitnessTip.id),
  version: z.literal(fastFitnessTip.version),
  assetId: z.string().regex(/^[\w-]{1,128}$/),
  durationMs: z.int().positive().max(180000),
  cuts: z.array(cutDecision).max(24),
  brollSlot: z.strictObject({ startMs: z.int().nonnegative(), endMs: z.int().positive() }).optional(),
  selection: z.enum(["ai", "conservative"]),
});
export type CutDecision = z.infer<typeof cutDecision>;

export const reviewCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("applyFirstCut"), jobId: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.strictObject({ action: z.literal("setCut"), cutId: z.string().regex(/^cut-\d+$/), active: z.boolean() }),
  z.strictObject({ action: z.literal("setBroll"), assetId: z.string().regex(/^[\w-]{1,128}$/).optional(), enabled: z.boolean() }),
  z.strictObject({ action: z.literal("autoZoom"), enabled: z.boolean(), preset: z.enum(["subtle", "punch", "rhythmic", "cinematic", "dynamic"]).default("punch") }),
  z.strictObject({ action: z.literal("trimPauses"), enabled: z.boolean() }),
  z.strictObject({ action: z.literal("removeFillers"), enabled: z.boolean().default(true) }),
  z.strictObject({ action: z.literal("hookTitle"), text: z.string().trim().min(1).max(90).optional(), enabled: z.boolean() }),
  z.strictObject({ action: z.literal("captionStyle"), preset: z.enum(captionPresetIds) }),
  z.strictObject({ action: z.literal("captionMode"), mode: z.enum(captionModes), animation: z.enum(["none", "fade", "pop"]).optional() }),
  z.strictObject({ action: z.literal("setZoom"), enabled: z.boolean() }),
  z.strictObject({ action: z.literal("setCaptionPosition"), position: z.enum(["top", "bottom"]) }),
  z.strictObject({ action: z.literal("removeMusic") }),
]);
