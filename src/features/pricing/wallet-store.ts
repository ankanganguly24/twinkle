import "server-only";
import type { Transaction } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import { projectStore } from "@/features/projects/project-store";
import { hdExportTokens, launchOffer, starterTokens, walletSchema, type Wallet } from "./offers";

const welcomeCode = "WELCOME50";
const initialWallet: Wallet = { balance: starterTokens, claimed: false, selectedPack: null };
const campaignRef = () => projectStore().collection("pricingCampaigns").doc("welcome50");
const walletRef = (uid: string) => projectStore().collection("pricingWallets").doc(uid);

export async function readWallet(uid: string) {
  const [snapshot, campaign] = await projectStore().getAll(walletRef(uid), campaignRef());
  const claimed = campaign.get("claimed") ?? 0;
  if (!Number.isSafeInteger(claimed) || claimed < 0) throw new Error("Invalid campaign count.");
  return {
    ...(snapshot.exists ? walletSchema.parse(snapshot.data()) : initialWallet),
    couponsRemaining: Math.max(0, launchOffer.limit - claimed),
  };
}

export async function updateWallet(uid: string, input: { code: string } | { pack: NonNullable<Wallet["selectedPack"]> }) {
  const db = projectStore();
  const ref = walletRef(uid);
  const campaign = campaignRef();
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const wallet = snapshot.exists ? walletSchema.parse(snapshot.data()) : initialWallet;
    if ("pack" in input) {
      if (wallet.selectedPack === input.pack) return { kind: "ok", wallet } as const;
      const updated = { ...wallet, selectedPack: input.pack };
      tx.set(ref, updated);
      return { kind: "ok", wallet: updated } as const;
    }
    if (input.code !== welcomeCode) return { kind: "invalid" } as const;
    if (wallet.claimed) return { kind: "ok", wallet } as const;
    const count = (await tx.get(campaign)).get("claimed") ?? 0;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid campaign count.");
    if (count >= launchOffer.limit) return { kind: "exhausted" } as const;
    const updated = { ...wallet, claimed: true, balance: wallet.balance + launchOffer.bonusTokens };
    tx.set(campaign, { claimed: count + 1 });
    tx.set(ref, updated);
    return { kind: "ok", wallet: updated } as const;
  }, { maxAttempts: 10 });
}

export async function unlockHdExport(tx: Transaction, uid: string, projectId: string, revisionId: string) {
  const ref = walletRef(uid);
  const key = createHash("sha256").update(JSON.stringify([projectId, revisionId])).digest("hex");
  const unlock = ref.collection("hdUnlocks").doc(key);
  if ((await tx.get(unlock)).exists) return true;
  const snapshot = await tx.get(ref);
  const wallet = snapshot.exists ? walletSchema.parse(snapshot.data()) : initialWallet;
  if (wallet.balance < hdExportTokens) return false;
  tx.set(ref, { ...wallet, balance: wallet.balance - hdExportTokens });
  tx.create(unlock, { projectId, revisionId, tokens: hdExportTokens, createdAt: Date.now() });
  return true;
}
