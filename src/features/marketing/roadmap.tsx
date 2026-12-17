import Link from "next/link";
import { ArrowRight, Check, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";

const shipped = [
  {
    title: "Get a filmable idea",
    description:
      "Today shapes a short brief around your creator profile and filming setup. Ideas includes sourced videos, and your feedback can guide what Twinkle recommends next.",
    details: ["Daily idea and shot plan", "Topic search and source links", "Like, skip and creator preferences"],
  },
  {
    title: "Make a project and keep it organized",
    description:
      "Save drafts, rename and duplicate projects, organize with folders, and archive work when you are done with it.",
    details: ["Drafts, folders and archive", "Project history and restore", "Cloud media expiry shown in the workspace"],
  },
  {
    title: "Edit your short",
    description:
      "Record or bring in footage, review it on a vertical timeline, generate timed captions and refine the edit with speech tools.",
    details: ["Local preview and opt-in cloud upload", "Caption templates, auto zoom and hook titles", "Pause and filler cleanup, audio levels and sound effects"],
  },
  {
    title: "Export and track your progress",
    description:
      "Download a 720p MP4 for free, use starter tokens to unlock 1080p for a saved edit, and see your creator check-ins in the studio.",
    details: ["MP4, SRT and thumbnail exports", "Token balance and export history", "Daily check-in streaks"],
  },
];

const planned = [
  {
    title: "Automatic B-roll and visual suggestions",
    description:
      "Match creator-approved cutaways to the words and moments they support, with a clear source and rights status.",
  },
  {
    title: "One-click edit treatments",
    description:
      "Choose a Twinkle edit style before processing, then review and adjust captions, pacing, music and cutaways before export.",
  },
  {
    title: "Daily vlog clip collection",
    description:
      "Collect short clips through the day and bring them together in one project with a clear storage limit.",
  },
  {
    title: "Creator checkout and pack fulfillment",
    description:
      "Launch paid token packs with verified payments and receipts. Pack prices are shown as a preview until checkout is ready.",
  },
];

export function Roadmap() {
  return (
    <div className="wrap py-14 md:py-20">
      <header className="mx-auto max-w-3xl text-center">
        <p className="kicker">Product roadmap</p>
        <h1 className="mt-5 text-[clamp(2.5rem,6vw,5rem)]">What Twinkle can do today—and what comes next.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
          A clear view of the working studio and the next capabilities we plan to build.
        </p>
      </header>

      <section className="mt-14 md:mt-20" aria-labelledby="roadmap-done">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-9 place-items-center bg-primary text-foreground"><Check className="size-5" aria-hidden /></span>
          <div>
            <p className="kicker">Available now</p>
            <h2 id="roadmap-done" className="text-3xl">Built and in the studio</h2>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {shipped.map((item) => (
            <article className="border bg-card p-5 md:p-7" key={item.title}>
              <h3 className="text-2xl">{item.title}</h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.description}</p>
              <ul className="mt-5 grid gap-2 border-t pt-4 text-sm">
                {item.details.map((detail) => <li className="flex items-start gap-2" key={detail}><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{detail}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-14 md:mt-20" aria-labelledby="roadmap-next">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-9 place-items-center border"><Clock3 className="size-5" aria-hidden /></span>
          <div>
            <p className="kicker">Planned</p>
            <h2 id="roadmap-next" className="text-3xl">What we are working toward</h2>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {planned.map((item) => (
            <article className="border border-foreground/20 p-5 md:p-7" key={item.title}>
              <h3 className="text-xl">{item.title}</h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <div className="mt-12 flex flex-wrap items-center justify-center gap-3 border-t pt-8 text-center">
        <p className="text-sm text-muted-foreground">The roadmap may change as creators use Twinkle.</p>
        <Button asChild><Link href="/signup">Try the studio <ArrowRight /></Link></Button>
      </div>
    </div>
  );
}
