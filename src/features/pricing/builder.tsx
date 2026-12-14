"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { features, plans, quote, type FeatureId } from "./catalog";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
export function Builder() {
  const [items, setItems] = useState<FeatureId[]>(["cut", "captions"]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function choose(plan: (typeof plans)[number]["name"]) {
    setBusy(true);
    setError(false);
    try {
      const selection = { plan, items };
      const response = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selection),
      });
      if (!response.ok) throw Error();
      sessionStorage.setItem("twinkle.selection", JSON.stringify(selection));
      const guest = sessionStorage.getItem("twinkle.guest") === "yes";
      let signedIn = false;
      if (!guest) {
        const { auth, configured } =
          await import("@/features/account/firebase");
        if (configured) {
          await auth().authStateReady();
          signedIn = !!auth().currentUser;
        }
      }
      router.push(guest || signedIn ? "/dashboard" : "/signup");
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <section className="wrap py-16">
      <div className="kicker">Pricing in INR</div>
      <h1 className="my-5">
        Pay for the parts <span className="text-primary">you use.</span>
      </h1>
      <p className="max-w-2xl text-lg">
        Choose any features, then pick a video pack. Each feature gets one use
        per video. Your first video is free at launch.
      </p>
      <div className="grid md:grid-cols-2 gap-x-12 my-10">
        {features.map((f) => (
          <label
            key={f.id}
            className="flex cursor-pointer gap-3 py-5 items-center border-b border-foreground/20"
          >
            <span className="flex-1">
              <strong className="block text-lg">{f.label}</strong>
              <span className="text-sm">{f.detail}</span>
            </span>
            <b>₹{f.price}</b>
            <Switch
              aria-label={f.label}
              checked={items.includes(f.id)}
              disabled={busy}
              onCheckedChange={(on) =>
                setItems(
                  on ? [...items, f.id] : items.filter((id) => id !== f.id),
                )
              }
            />
          </label>
        ))}
      </div>
      <div className="grid md:grid-cols-3 gap-5" aria-live="polite">
        {plans.map((t) => (
          <div key={t.name} className="p-7 bg-card border flex flex-col gap-4">
            <h3>{t.name}</h3>
            <p>
              {t.uses} video{t.uses === 1 ? "" : "s"}{" "}
              {t.discount ? "· Save " + t.discount + "%" : "· One time"}
            </p>
            <div className="text-5xl font-semibold tracking-tighter">
              ₹
              {items.length
                ? quote({ plan: t.name, items }).amount.toLocaleString("en-IN")
                : 0}
            </div>
            <Button
              disabled={!items.length || busy}
              onClick={() => choose(t.name)}
            >
              Choose {t.name} <ArrowRight />
            </Button>
          </div>
        ))}
      </div>
      <p role="status" className="mt-6">
        {error
          ? "Could not save your selection. Please try again."
          : items.length
            ? "Preview pricing. Your selection follows you to the studio on this tab. No payment will be taken."
            : "Select at least one feature to continue."}
      </p>
    </section>
  );
}
