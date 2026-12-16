"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Camera as CameraIcon,
  Lightbulb,
  RefreshCw,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Profile } from "@/features/account/profile";
import { Camera } from "./camera";
import { useDashboard } from "./dashboard-state";
import { addCreatorContext } from "./reel-brief";
import { references } from "./references";
import { getReelPlan, parseFilmingSetup } from "./reel-planner";

export function TodayPlanner({
  profile,
  streak,
}: {
  profile: Profile;
  streak: ReactNode;
}) {
  const router = useRouter();
  const { draft, prepareBrief, setFiles } = useDashboard();
  const [constraint, setConstraint] = useState("");
  const [setup, setSetup] = useState(() =>
    parseFilmingSetup("", profile.format),
  );
  const [index, setIndex] = useState(0);
  const [alternate, setAlternate] = useState(false);
  const [notice, setNotice] = useState("");
  const plan = getReelPlan(profile.niche, index, setup, alternate);

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSetup(parseFilmingSetup(constraint, profile.format));
    setIndex(0);
    setAlternate(false);
    setNotice("Your Reel plan is ready.");
  }

  function shortcut(value: string) {
    const next = constraint.toLowerCase().includes(value.toLowerCase())
      ? constraint
      : [value, constraint.trim()].filter(Boolean).join(". ").slice(0, 500);
    setConstraint(next);
    setSetup(parseFilmingSetup(next, profile.format));
    setAlternate(false);
    setNotice("Your Reel plan is ready.");
  }

  function adapt() {
    const next = parseFilmingSetup(constraint, profile.format);
    if (JSON.stringify(next) === JSON.stringify(setup))
      setAlternate(!alternate);
    else {
      setSetup(next);
      setAlternate(false);
    }
    setNotice("Your setup has been adapted. The topic stays the same.");
  }

  function makeVideo() {
    const reference = references.find((item) => item.url === plan.source?.url);
    prepareBrief(
      addCreatorContext(
        {
          title: plan.title,
          script: plan.script,
          shots: plan.shots,
          why: plan.why,
          reference,
        },
        profile,
      ),
      setup.existing ? "existing" : setup.silent ? "quiet" : "spoken",
    );
    router.push("/dashboard/editor?brief=1");
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <p className="font-ui text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {profile.niche} creator
        </p>
        <h1 className="mt-2 break-words text-4xl md:text-5xl">
          Hey, {profile.name.split(" ")[0]}.
        </h1>
      </div>
      <form onSubmit={generate} className="mb-6 border bg-card p-5 md:p-6">
        <label htmlFor="filming-setup" className="text-xl font-semibold">
          What can you film right now?
        </label>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <Input
            id="filming-setup"
            className="h-11 flex-1"
            placeholder="I’m sitting on a chair and have five minutes."
            maxLength={500}
            value={constraint}
            onChange={(event) => setConstraint(event.target.value)}
          />
          <Button type="submit">
            Get my Reel plan <ArrowRight />
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => shortcut("Too loud to record")}
          >
            Too loud to record
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => shortcut("I already have clips")}
          >
            I already have clips
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => shortcut("I have two minutes")}
          >
            I have two minutes
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          The planner can use your time, seating, noise, location and existing
          clips.
        </p>
      </form>
      {draft && (
        <section className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-primary bg-secondary p-4">
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Unfinished edit
            </p>
            <h2 className="mt-1 text-xl">{draft.title}</h2>
          </div>
          <Button onClick={() => router.push("/dashboard/editor")}>
            Continue editing <ArrowRight />
          </Button>
        </section>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(250px,0.8fr)]">
        <section
          className="min-w-0 border bg-card"
          aria-labelledby="today-idea-title"
        >
          <div className="border-b bg-secondary p-5 md:p-6">
            <p className="kicker">
              <Lightbulb className="size-4" /> Today’s idea
            </p>
            <h2 id="today-idea-title" className="mt-4 text-2xl md:text-3xl">
              {plan.title}
            </h2>
          </div>
          <div className="grid gap-5 p-5 md:p-6">
            <div>
              <h3 className="text-lg">
                {setup.silent || setup.existing
                  ? "What to say or show"
                  : "What to say"}
              </h3>
              <blockquote className="mt-2 border-l-4 border-primary bg-background p-4 text-base leading-relaxed">
                {plan.script}
              </blockquote>
            </div>
            <div>
              <h3 className="text-lg">How to film it</h3>
              <ol className="mt-3 grid gap-2">
                {plan.shots.map((shot, i) => (
                  <li key={shot} className="flex gap-3 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center border font-ui text-xs font-semibold">
                      {i + 1}
                    </span>
                    <span>{shot}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h3 className="text-lg">Why it fits today</h3>
              <p className="mt-2 text-sm text-muted-foreground">{plan.why}</p>
              {profile.audience && (
                <p className="mt-2 text-sm">Audience · {profile.audience}</p>
              )}
              {profile.experience && (
                <p className="mt-2 text-sm">
                  Draw on your experience · {profile.experience}
                </p>
              )}
            </div>
            <details className="border-y py-3 text-sm">
              <summary className="cursor-pointer font-semibold">
                Why this idea?
              </summary>
              <p className="mt-2 text-muted-foreground">
                {plan.source
                  ? "The source below supports the exercise guidance. The script and filming plan are suggested wording."
                  : "This is a suggested topic based on your profile and filming setup. No external source was used for this idea."}
              </p>
              {plan.source && (
                <p className="mt-2">
                  <a
                    className="font-semibold underline underline-offset-4"
                    href={plan.source.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {plan.source.title}
                  </a>{" "}
                  · {plan.source.supports}
                </p>
              )}
            </details>
            <div className="flex flex-wrap gap-2">
              <Button onClick={makeVideo}>
                Make this video <ArrowRight />
              </Button>
              <Button variant="outline" onClick={adapt}>
                Adapt this idea
              </Button>
              <Button variant="ghost" asChild>
                <Link href="/dashboard/ideas">
                  <RefreshCw /> More ideas
                </Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground" role="status">
              {notice}
            </p>
          </div>
        </section>
        <aside className="grid gap-4">
          <section className="border bg-card p-5">
            <h2 className="text-xl">Record or upload</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your clips stay local by default.
            </p>
            <div className="mt-4 grid gap-2">
              <Camera
                disabled={false}
                label="Record a take"
                onCapture={(file) => {
                  setFiles([file]);
                  router.push("/dashboard/editor");
                }}
              />
              <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 border bg-background px-4 font-ui text-sm font-semibold has-focus-visible:outline-2">
                <Upload className="size-4" />
                Upload footage
                <input
                  className="sr-only"
                  type="file"
                  accept="video/*"
                  multiple
                  onChange={(event) => {
                    const files = Array.from(
                      event.currentTarget.files ?? [],
                    ).slice(0, 6);
                    event.currentTarget.value = "";
                    if (files.length) {
                      setFiles(files);
                      router.push("/dashboard/editor");
                    }
                  }}
                />
              </label>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              <CameraIcon className="mr-1 inline size-3" />
              Up to 6 clips · local preview
            </p>
          </section>
          {streak}
        </aside>
      </div>
    </div>
  );
}
