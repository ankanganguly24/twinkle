"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Ticket } from "lucide-react";
import { auth } from "@/features/account/firebase";
import { walletStatusSchema } from "./offers";

export const couponChanged = "twinkle-coupon-changed";

export function CouponAvailability() {
  const [remaining, setRemaining] = useState<number>();

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const user = auth().currentUser;
        if (!user) return;
        const response = await fetch("/api/pricing/wallet", {
          headers: { Authorization: `Bearer ${await user.getIdToken()}` },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Could not read coupon availability.");
        const wallet = walletStatusSchema.parse(await response.json());
        if (!controller.signal.aborted) setRemaining(wallet.couponsRemaining);
      } catch {
        if (!controller.signal.aborted) setRemaining(undefined);
      }
    }
    void refresh();
    window.addEventListener(couponChanged, refresh);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener(couponChanged, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return <Link href="/dashboard/plans#coupon" className={`inline-flex min-h-9 items-center gap-2 border bg-card px-3 text-xs font-semibold tabular-nums ${remaining !== undefined && remaining <= 10 ? "border-warning text-warning" : "text-foreground"}`}>
    <Ticket className="size-4" aria-hidden />
    <span>{remaining === undefined ? "Welcome coupons" : remaining === 0 ? "Welcome coupons sold out" : `${remaining} welcome ${remaining === 1 ? "coupon" : "coupons"} left`}</span>
  </Link>;
}
