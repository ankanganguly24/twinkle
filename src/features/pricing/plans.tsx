import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioAction } from "@/features/marketing/studio-action";

const plans = [
  {
    name: "Normal",
    summary: "Make and post fitness videos with the essentials.",
    price: "₹400",
    features: [
      "Record or upload a take",
      "English captions and noise reduction",
      "Remove long pauses, fumbles and fillers",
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
          Pick the tools that fit your fitness content routine.
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {plans.map(({ name, summary, features, price }) => (
            <article
              key={name}
              className="grid content-start gap-5 border border-foreground/25 bg-card p-6 md:p-8"
            >
              <div>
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
          Plans and checkout are being prepared. The shot planner and local
          clip preview are available today.
        </p>
        {standalone ? <StudioAction className="mt-5" /> : (
          <Button asChild className="mt-5">
            <Link href="/pricing">See pricing <ArrowRight /></Link>
          </Button>
        )}
      </div>
    </section>
  );
}
