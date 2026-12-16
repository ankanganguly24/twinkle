import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioAction } from "@/features/marketing/studio-action";

const plans = [
  {
    name: "Normal",
    summary: "For creators making fitness Reels regularly.",
    price: "₹400",
    features: [
      "Record or upload a take",
      "Editable English captions",
      "First-cut suggestions with restorable trims",
      "Complete vertical MP4 export",
    ],
  },
  {
    name: "Creator",
    summary: "Build a routine you can keep up with.",
    price: "₹800",
    features: [
      "Everything in Normal, with higher monthly usage",
      "30-day coach and sourced ideas",
      "Multiple timed visuals and motion titles",
      "Soundtrack controls and advanced editing tools",
    ],
  },
];

export function Plans({ standalone = false }: { standalone?: boolean }) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <section
      id="pricing"
      aria-labelledby="plans-title"
      className="bg-secondary py-16 md:py-24"
    >
      <div className="wrap">
        <p className="kicker">Simple monthly pricing</p>
        <Heading id="plans-title" className="mt-5 max-w-3xl">
          Start with one Reel.
        </Heading>
        <p className="mt-4 max-w-2xl text-lg">
          Try Twinkle in the free preview. Paid plans are planned for after the preview.
        </p>
        <article className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-foreground/25 bg-card p-6 md:p-8">
          <div>
            <h3 className="text-2xl">Free preview</h3>
            <p className="mt-2">Plan an idea and try Fast Fitness Tip on one short talking-to-camera clip.</p>
          </div>
          <StudioAction />
        </article>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {plans.map(({ name, summary, features, price }) => (
            <article
              key={name}
              className="grid content-start gap-5 border border-foreground/25 bg-card p-6 md:p-8"
            >
              <div>
                <p className="mb-2 text-sm font-semibold text-muted-foreground">Planned</p>
                <h3 className="text-4xl">{name}</h3>
                <p className="mt-2">{summary}</p>
                {price && (
                  <p className="mt-5 font-ui text-3xl font-semibold">
                    {price}<span className="text-base font-normal"> / month</span>
                  </p>
                )}
              </div>
              <ul className="grid gap-3 border-t pt-4">
                {features.map((feature) => (
                  <li className="flex gap-3" key={feature}>
                    <Check aria-hidden className="mt-1 size-4 shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p className="mt-5 max-w-2xl text-sm">
          Paid checkout is closed during the preview. Monthly export allowances will be announced with paid plans.
        </p>
        {!standalone && (
          <Button asChild className="mt-5">
            <Link href="/pricing">See pricing <ArrowRight /></Link>
          </Button>
        )}
      </div>
    </section>
  );
}
