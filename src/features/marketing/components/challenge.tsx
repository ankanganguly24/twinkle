import Link from "next/link";
import { ArrowRight, ArrowUpRight, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Challenge() {
  return (
    <section
      className="wrap grid gap-8 py-16 md:grid-cols-2 md:items-center md:gap-16 md:py-24"
      aria-labelledby="challenge-title"
    >
      <div>
        <p className="kicker">30-day fitness challenge · Preview</p>
        <h2 id="challenge-title" className="mt-5">
          One idea for today.
        </h2>
        <p className="mt-5 max-w-lg text-lg">
          The planned coach starts with what you can film today. After you
          publish, it helps you pick one thing to try in your next Reel.
        </p>
        <Button className="mt-6" asChild>
          <Link href="/signup">
            Try the shot planner <ArrowRight />
          </Link>
        </Button>
      </div>
      <article className="border border-foreground/20 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-secondary p-5 font-ui text-sm font-semibold">
          <span>Day 1 of 30 · Sample brief</span>
          <span className="inline-flex items-center gap-2">
            <Clock3 className="size-4" aria-hidden />5 min to film
          </span>
        </div>
        <div className="space-y-4 p-5 md:p-7">
          <h3>One thing I wish I’d known about bodyweight squats.</h3>
          <p>
            <strong>Why it fits.</strong> You can teach one cue in a single take
            and show it with one rep, using just your phone.
          </p>
          <p>
            <strong>If the gym gets loud.</strong> Film a side-angle rep and
            save your cue as on-screen text. Use an existing clip if you already
            have one.
          </p>
          <a
            className="inline-flex min-h-11 items-center gap-2 font-ui text-sm font-medium underline underline-offset-4"
            href="https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/"
          >
            Source: ACE bodyweight squat guide{" "}
            <ArrowUpRight className="size-4" aria-hidden />
          </a>
        </div>
      </article>
    </section>
  );
}
