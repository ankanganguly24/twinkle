import { z } from "zod";

export const starterTokens = 10;
export const hdExportTokens = 10;
export const launchOffer = { percent: 50, limit: 50, bonusTokens: 50 } as const;

export const packs = {
  creator: { name: "Creator", rupees: 299, tokens: 100, summary: "For creators publishing a regular series." },
  studio: { name: "Studio", rupees: 699, tokens: 300, summary: "For creators finishing videos in batches." },
} as const;
export const packId = z.enum(["creator", "studio"]);
export type PackId = z.infer<typeof packId>;
export const walletSchema = z.object({
  balance: z.number().int().nonnegative(),
  claimed: z.boolean(),
  selectedPack: packId.nullable(),
});
export const walletStatusSchema = walletSchema.extend({ couponsRemaining: z.int().min(0).max(launchOffer.limit) });
export type Wallet = z.infer<typeof walletSchema>;

export function packPrice(rupees: number, claimed: boolean) {
  return claimed ? rupees * (100 - launchOffer.percent) / 100 : rupees;
}

export function formatPrice(rupees: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2 }).format(rupees);
}
