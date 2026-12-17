"use client";

import { useEffect, useState } from "react";
import { Ticket, Wallet as WalletIcon } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { auth } from "@/features/account/firebase";
import {
  hdExportTokens, launchOffer, packs, walletSchema, type PackId, type Wallet,
} from "./offers";
import { couponChanged } from "./coupon-availability";
import { PlanCards } from "./plan-cards";

async function loadWallet(signal?: AbortSignal, input?: { code: string } | { pack: PackId }) {
  const user = auth().currentUser;
  if (!user) throw new Error("Sign in to use your token wallet.");
  const headers = { Authorization: `Bearer ${await user.getIdToken()}` };
  const response = await fetch("/api/pricing/wallet", input ? {
    method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(input),
  } : { headers, signal });
  const data: unknown = await response.json();
  if (!response.ok) {
    const result = z.object({ error: z.string() }).safeParse(data);
    throw new Error(result.success ? result.data.error : "Could not update your wallet.");
  }
  return walletSchema.parse(data);
}

export function OfferPanel() {
  const [wallet, setWallet] = useState<Wallet>();
  const [couponOpen, setCouponOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void loadWallet(controller.signal).then(loaded => {
      if (!controller.signal.aborted) setWallet(current => current ?? loaded);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted)
        setError(failure instanceof Error ? failure.message : "Could not load your wallet.");
    });
    return () => controller.abort();
  }, []);

  async function submit(input: { code: string } | { pack: PackId }) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const updated = await loadWallet(undefined, input);
      setWallet(updated);
      setMessage("pack" in input
        ? `${packs[input.pack].name} saved as your preferred pack. No payment was taken.`
        : `Welcome offer applied. ${launchOffer.bonusTokens} bonus tokens added on your first claim.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update your wallet.");
    } finally {
      if ("code" in input) window.dispatchEvent(new Event(couponChanged));
      setBusy(false);
    }
  }

  return (
    <>
      <section id="coupon" aria-labelledby="wallet-title" className="mt-5 grid scroll-mt-20 gap-4 border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="wallet-title" className="flex items-center gap-2 text-xl"><WalletIcon aria-hidden className="size-5" /> Your token wallet</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {wallet ? `${wallet.balance} tokens available · ${Math.floor(wallet.balance / hdExportTokens)} new 1080p edits` :
                error ? "Balance unavailable." : "Loading your token balance…"}
            </p>
          </div>
          {wallet?.claimed ? <strong className="text-sm">Welcome offer active</strong> :
            <Button variant="outline" type="button" aria-expanded={couponOpen} aria-controls="coupon-entry" onClick={() => setCouponOpen(!couponOpen)}>
              <Ticket aria-hidden /> Have a coupon code?
            </Button>}
        </div>
        <div id="coupon-entry" hidden={!couponOpen || wallet?.claimed}>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
            event.preventDefault();
            if (!busy && code.trim()) void submit({ code });
          }}>
            <label className="grid gap-1 text-sm font-medium">Coupon code
              <Input className="h-11" value={code} onChange={(event) => setCode(event.target.value)}
                autoComplete="off" maxLength={40} required />
            </label>
            <Button type="submit" disabled={busy || !code.trim()}>Apply coupon</Button>
          </form>
        </div>
        <p className="text-sm text-muted-foreground">The welcome offer adds {launchOffer.bonusTokens} tokens today and reserves {launchOffer.percent}% off your first future pack. Limited to {launchOffer.limit} accounts, one claim per account.</p>
        {message && <p role="status" className="text-sm">{message}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </section>
      <PlanCards discounted={wallet?.claimed} packAction={(pack) => {
        const selected = wallet?.selectedPack === pack;
        return <Button variant="outline" className="mt-auto self-start" disabled={busy || selected} onClick={() => void submit({ pack })}>
          {selected ? "Preference saved" : `Save ${packs[pack].name} preference`}
        </Button>;
      }} />
    </>
  );
}
