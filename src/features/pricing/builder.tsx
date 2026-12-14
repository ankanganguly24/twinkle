"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { features, plans, quote, type FeatureId } from "./catalog";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
export function Builder({ embedded = false }: { embedded?: boolean }) {
  const [items, setItems] = useState<FeatureId[]>(["cut", "captions"]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const singleAmount = items.length
    ? quote({ plan: "Single", items }).amount
    : 0;
  const Heading = embedded ? "h2" : "h1";
  const selected = features.filter(({ id }) => items.includes(id));
  const formatAmount = (amount: number) => amount.toLocaleString("en-IN");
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
    <section
      id={embedded ? "pricing" : undefined}
      aria-labelledby="price-heading"
      className={embedded ? "bg-secondary py-16 md:py-24" : "py-16"}
    >
      <div className="wrap">
        <p className="kicker">Pricing preview · INR</p>
        <Heading id="price-heading" className="my-5 max-w-3xl">
          {embedded
            ? "Pay for what you actually use."
            : "Pay for the parts you use."}
        </Heading>
        <p className="max-w-2xl text-lg">
          Choose the features you need. Build a plan around the way you create.
        </p>
        <div className="my-8 grid gap-x-12 md:my-10 md:grid-cols-2">
          {features.map((f) => (
            <label
              key={f.id}
              className="flex cursor-pointer items-center gap-3 border-b border-foreground/20 py-4"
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
                  setItems((current) =>
                    on
                      ? [...current, f.id]
                      : current.filter((id) => id !== f.id),
                  )
                }
              />
            </label>
          ))}
        </div>
        {embedded && (
          <p className="mb-5 font-ui text-sm">
            <strong>Selected:</strong>{" "}
            {selected.map(({ label }) => label).join(", ") ||
              "Choose at least one feature"}
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-3" aria-live="polite">
          {plans.map((t) => {
            const total = items.length
              ? quote({ plan: t.name, items }).amount
              : 0;
            const savings = singleAmount * t.uses - total;
            return (
              <div
                key={t.name}
                className="flex flex-col gap-4 border border-foreground/25 bg-card p-5 md:p-7"
              >
                <h3>{t.name}</h3>
                <p>
                  {t.uses} video{t.uses === 1 ? "" : "s"}{" "}
                  {t.discount ? "· Save " + t.discount + "%" : "· One time"}
                </p>
                <div
                  key={total}
                  className="price-number text-5xl font-semibold tracking-tighter"
                >
                  ₹{formatAmount(total)}
                </div>
                {embedded && (
                  <p className="text-sm">
                    {savings > 0
                      ? `Save ₹${formatAmount(savings)} versus ${t.uses} Singles`
                      : "One-time pack estimate"}
                  </p>
                )}
                <Button
                  disabled={!items.length || busy}
                  onClick={() => choose(t.name)}
                >
                  Choose {t.name} <ArrowRight />
                </Button>
              </div>
            );
          })}
        </div>
        <p role="status" className="mt-6">
          {error
            ? "Could not save your selection. Please try again."
            : items.length
              ? "Estimates only. Your selection follows you to the studio on this tab. Checkout is planned."
              : "Select at least one feature to continue."}
        </p>
      </div>
    </section>
  );
}
