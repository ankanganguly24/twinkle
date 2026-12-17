"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera as CameraIcon,
  ExternalLink,
  Plus,
  Sparkles,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Profile } from "@/features/account/profile";
import { auth } from "@/features/account/firebase";
import { FeedbackControls, useCreatorFeedback } from "@/features/ideas/feedback-controls";
import { filmNowResponseSchema, type YouTubeIdea } from "@/features/ideas/ideas-schema";
import { Camera } from "./camera";
import { useDashboard } from "./dashboard-state";
import { addCreatorContext, type ReelBrief } from "./reel-brief";
import { references } from "./references";
import { parseFilmingSetup } from "./reel-planner";
import { isQuickSilentSetup, quickFilmReference } from "./quick-film-plan";
import { RecentProjects } from "./recent-projects";
import { StreakCard, StudioStats, useStudioCheckIn } from "./streak-card";

async function fetchDailyIdea(setup: string, readOnly: boolean, signal?: AbortSignal) {
  const user = auth().currentUser;
  if (!user) throw new Error("Sign in again to open your daily idea.");
  for (let attempt = 0; attempt < 31; attempt++) {
    const response = await fetch("/api/ideas/film-now", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "daily", setup, readOnly }),
      signal,
    });
    if (response.status === 204) return null;
    if (response.status === 422) throw new Error("We couldn’t verify a relevant source for today’s idea. Try again later.");
    if (response.status === 202) {
      await new Promise(resolve => setTimeout(resolve, 2_000));
      continue;
    }
    if (!response.ok) break;
    return filmNowResponseSchema.parse(await response.json());
  }
  throw new Error("Couldn’t open your daily idea. Try again.");
}

function splitHookAndPayoff(plan: NonNullable<Awaited<ReturnType<typeof fetchDailyIdea>>>["plan"]) {
  const unquote = (value: string) => value.trim().replace(/^[\s"'“‘]+|[\s"'”’]+$/g, "");
  if (plan.hook && plan.payoff) return { hook: unquote(plan.hook), payoff: unquote(plan.payoff) };
  const hook = plan.script.match(/(?:opening(?: hook)?|hook)\s*:\s*([\s\S]*?)(?=payoff\s*:|$)/i)?.[1]?.trim();
  const payoff = plan.script.match(/payoff\s*:\s*([\s\S]*)$/i)?.[1]?.trim();
  if (hook && payoff) return { hook: unquote(hook), payoff: unquote(payoff) };
  const sentences = plan.script.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(value => value.trim()).filter(Boolean) ?? [];
  if (sentences.length > 1) return { hook: unquote(sentences[0]), payoff: unquote(sentences.slice(1).join(" ")) };
  const words = plan.script.trim().split(/\s+/);
  const midpoint = Math.ceil(words.length / 2);
  return { hook: words.slice(0, midpoint).join(" "), payoff: words.slice(midpoint).join(" ") };
}

function compactViews(viewCount?: number) {
  if (viewCount === undefined) return "Views unavailable";
  return `${new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(viewCount)} views`;
}

function EvidenceCards({ evidence }: { evidence: YouTubeIdea[] }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {evidence.map(video => <a key={video.id}
      className="group grid min-w-0 grid-cols-[112px_minmax(0,1fr)] gap-3 overflow-hidden border bg-background p-2 transition-colors hover:bg-secondary focus-visible:bg-secondary"
      href={video.url} target="_blank" rel="noreferrer" aria-label={`${video.title}, ${compactViews(video.viewCount)} (opens YouTube in a new tab)`}>
      <Image className="aspect-video h-full w-full self-start object-cover" src={`https://img.youtube.com/vi/${video.id}/mqdefault.jpg`}
        alt="" width={168} height={94} unoptimized />
      <span className="flex min-w-0 flex-col justify-between gap-2 py-1">
        <span className="line-clamp-2 text-sm font-semibold leading-snug">{video.title}</span>
        <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{compactViews(video.viewCount)}</span>
          <ExternalLink className="size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
        </span>
      </span>
    </a>)}
  </div>;
}

function countdownLabel(milliseconds: number) {
  if (milliseconds <= 0) return "Your next idea is ready";
  const minutes = Math.ceil(milliseconds / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainingMinutes = minutes % 60;
  if (days) return `Next idea in ${days}d ${hours}h`;
  return `Next idea in ${hours}h ${remainingMinutes}m`;
}

export function TodayPlanner({ profile }: { profile: Profile }) {
  const checkIn = useStudioCheckIn();
  const router = useRouter();
  const memory = useCreatorFeedback();
  const { draft, prepareBrief, setFiles } = useDashboard();
  const [constraint, setConstraint] = useState("");
  const [daily, setDaily] = useState<Awaited<ReturnType<typeof fetchDailyIdea>>>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true);
  const [countdown, setCountdown] = useState(0);
  const plan = daily?.plan;
  const nextIdeaAt = daily?.nextIdeaAt;
  const feedbackId = daily?.feedbackId ?? nextIdeaAt;

  useEffect(() => {
    const controller = new AbortController();
    void fetchDailyIdea("", true, controller.signal)
      .then(result => { if (!controller.signal.aborted) setDaily(result); })
      .catch(() => { if (!controller.signal.aborted) setNotice("Couldn’t load your saved idea. Try again below."); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!nextIdeaAt) return;
    const update = () => {
      const remaining = Date.parse(nextIdeaAt) - Date.now();
      setCountdown(Math.max(0, remaining));
      if (remaining <= 0) setDaily(null);
    };
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, [nextIdeaAt]);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const quick = isQuickSilentSetup(parseFilmingSetup(constraint, profile.format));
    if (plan && !quick) {
      setNotice("Enter up to 30 seconds and say you can’t speak.");
      return;
    }
    setBusy(true);
    setNotice(quick ? "Fitting the idea to your setup…" : "Researching an idea for your audience…");
    try {
      const result = await fetchDailyIdea(constraint, false);
      setDaily(result);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn’t open your daily idea. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function makeVideo() {
    if (!plan) return;
    const guide = references.find(item => item.url === plan.source?.url);
    const video = daily?.evidence?.[0];
    let reference: ReelBrief["reference"];
    if (video) {
      reference = {
        id: video.id, title: video.title.slice(0, 120), source: "YouTube",
        url: video.url, date: video.publishedAt?.slice(0, 10) ?? "", dateLabel: "Published",
        takeaway: "A video matched to the topic of today’s idea.",
      };
    } else if (plan.source?.url === quickFilmReference.url) {
      reference = quickFilmReference;
    } else if (guide) {
      reference = {
        id: guide.id, title: guide.title, source: guide.source, url: guide.url,
        date: guide.date, dateLabel: guide.dateLabel, takeaway: guide.takeaway,
      };
    }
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
      daily?.mode ?? (profile.format === "Silent vlog" ? "quiet" : "spoken"),
    );
    if (feedbackId) void memory.update("POST", { kind: "daily", id: feedbackId, reaction: "used" });
    router.push("/dashboard/editor?brief=1");
  }

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center border bg-secondary text-xl font-bold sm:size-14" aria-hidden>{profile.name.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0">
            <h1 className="break-words text-3xl sm:text-4xl">Hey, {profile.name.split(" ")[0]}.</h1>
            <p className="mt-1 text-sm text-muted-foreground">{profile.niche} creator · {profile.format}</p>
          </div>
        </div>
        <Button asChild><Link href="/dashboard/editor"><Plus aria-hidden /> New video</Link></Button>
      </header>
      <StudioStats activity={checkIn.state} />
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
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(245px,1fr)]">
        <div className="grid min-w-0 gap-4">
        {plan ? <section className="min-w-0 border bg-card" aria-labelledby="today-idea-title">
          <header className="border-b bg-secondary/50 p-5 md:p-7">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              <span className="inline-flex items-center gap-2 text-foreground"><Sparkles className="size-4 text-primary" aria-hidden /> Today’s idea</span>
              <span aria-hidden>·</span><span>Made for you</span>
            </div>
            {plan.recordingSeconds && <p className="mt-3 text-sm font-semibold">{plan.recordingSeconds} seconds · One shot · No talking</p>}
            <h2 id="today-idea-title" className="mt-4 max-w-3xl break-words text-3xl md:text-4xl">{plan.title}</h2>
          </header>
          <div className="grid gap-5 p-5 md:p-7">
            {plan.recordingSeconds && <p className="text-sm text-muted-foreground">{plan.shots[0]}</p>}
            {plan.recordingSeconds && plan.recordingSeconds < 6 ? <p className="border bg-secondary/50 p-4">On-screen text: {plan.script}</p> : <div className="grid items-stretch gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center">
              {(() => {
                const { hook, payoff } = splitHookAndPayoff(plan);
                return <>
                  <div className="min-w-0 border bg-secondary/50 p-4 md:p-5">
                    <p className="font-ui text-[11px] font-bold tracking-widest text-muted-foreground">OPENING HOOK</p>
                    <p className="mt-2 text-base leading-relaxed">{hook}</p>
                  </div>
                  <ArrowRight className="hidden size-5 text-primary md:block" aria-label="leads to payoff" />
                  <div className="min-w-0 border bg-secondary/50 p-4 md:p-5">
                    <p className="font-ui text-[11px] font-bold tracking-widest text-muted-foreground">PAYOFF</p>
                    <p className="mt-2 text-base leading-relaxed">{payoff}</p>
                  </div>
                </>;
              })()}
            </div>}

            <section className="grid gap-2" aria-labelledby="why-this-works">
              <h3 id="why-this-works" className="flex items-center gap-2 text-lg font-semibold"><Sparkles className="size-4 text-primary" aria-hidden /> Why this works</h3>
              <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{plan.why}</p>
            </section>
            <section className="grid gap-3" aria-labelledby="research-references">
              <h3 id="research-references" className="text-base font-semibold">Sources &amp; references</h3>
              {!!daily?.evidence?.length && <EvidenceCards evidence={daily.evidence} />}
              {plan.source && <a className="text-sm font-semibold hover:underline" href={plan.source.url} target="_blank" rel="noreferrer">
                {plan.source.title} <ExternalLink className="inline size-3.5" aria-hidden />
              </a>}
            </section>

            <div className="grid gap-4 border-t pt-5 2xl:grid-cols-[minmax(0,1fr)_auto] 2xl:items-center">
              <Button className="h-11 w-full justify-between px-5 md:w-fit" onClick={makeVideo}>Make this video <ArrowRight /></Button>
              {feedbackId && <FeedbackControls key={feedbackId} memory={memory} target={{ kind: "daily", id: feedbackId }} />}
            </div>
            <p className="text-sm text-muted-foreground" role="status">{memory.message}</p>
            {!plan.recordingSeconds && <details className="border-t pt-3">
              <summary className="cursor-pointer text-sm font-semibold">Only have a few seconds?</summary>
              <form className="mt-3 grid gap-3" onSubmit={generate}>
                <label className="grid gap-1 text-sm">Your filming setup
                  <Input maxLength={500} value={constraint} onChange={event => setConstraint(event.target.value)}
                    placeholder="I’m seated, have 10 seconds, and can’t speak." />
                </label>
                <Button type="submit" variant="outline" className="justify-self-start" disabled={busy}>Fit to my setup</Button>
                {notice && <p className="text-sm text-muted-foreground" role="status">{notice}</p>}
              </form>
            </details>}
            {nextIdeaAt && <p className="border-t pt-4 text-sm text-muted-foreground">
              <time dateTime={nextIdeaAt}>{countdownLabel(countdown)}</time>
            </p>}
          </div>
        </section> : <section className="min-w-0 border bg-card" aria-labelledby="filming-question">
          <form onSubmit={generate} className="grid gap-4 p-5 md:p-6">
            <div>
              <Sparkles className="mb-3 size-5 text-primary" aria-hidden />
              <h2 id="filming-question" className="text-xl font-semibold">
                <label htmlFor="filming-setup">What can you film right now?</label>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">Tell us what you have time for. Your idea comes with a source you can open.</p>
            </div>
            <div className="flex flex-wrap gap-2" aria-label="Filming setup suggestions">
              {["I have five minutes.", "I can’t speak out loud.", "I already have clips."].map(hint =>
                <Button key={hint} type="button" size="sm" variant="outline" disabled={busy}
                  aria-pressed={hint === constraint} onClick={() => setConstraint(hint)}>{hint}</Button>
              )}
            </div>
            <Input id="filming-setup" className="h-11" maxLength={500}
              placeholder="I have five minutes and can’t speak out loud."
              value={constraint} onChange={event => setConstraint(event.target.value)} />
            <Button className="justify-self-start" type="submit" disabled={busy}>Get today’s idea <ArrowRight /></Button>
            {notice && <p className="text-sm text-muted-foreground" role="status">{notice}</p>}
          </form>
        </section>}
          <RecentProjects />
        </div>
        <aside aria-label="Recording and check-ins" className="grid gap-4">
          <section className="border bg-card p-5">
            <h2 className="flex items-center gap-2 text-xl"><CameraIcon className="size-5 text-primary" aria-hidden /> Record or upload</h2>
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
          <StreakCard {...checkIn} />
        </aside>
      </div>
    </div>
  );
}
