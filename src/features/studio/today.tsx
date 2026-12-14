"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  Lightbulb,
  Sparkles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { LocalDraft } from "./projects";
import { Camera } from "./camera";

type Mode = "spoken" | "quiet" | "existing";

const spokenShots = [
  ["0–5 sec", "Open to camera: ‘A squat feels steadier when your feet are set first.’"],
  ["5–15 sec", "Show one bodyweight squat from the side. Keep your feet in frame."],
  ["15–20 sec", "Come back to camera and repeat the one cue viewers should try."],
];

const quietShots = [
  ["Shot 1", "Wide side angle · Text: Set your feet about shoulder-width apart."],
  ["Shot 2", "One slow squat · Text: Sit between your hips; keep your chest tall."],
  ["Shot 3", "Hold your standing position · Text: Keep your heels grounded."],
];

const existingShots = [
  ["Find the moment", "Pick the clearest side-angle squat from the clips you already have."],
  ["Show the cue", "Use the rep where your feet and hips are both visible."],
  ["Add a takeaway", "Put one short form cue on screen so the video works without new audio."],
];

function directionsFor(mode: Mode) {
  const shots = mode === "quiet" ? quietShots : mode === "existing" ? existingShots : spokenShots;
  return shots.map(([time, cue]) => `${time}: ${cue}`).join("\n");
}

export function Today({
  name,
  draft,
  publishedCount,
  onContinue,
  onMakeVideo,
  onRecord,
  onUpload,
}: {
  name: string;
  draft: LocalDraft | null;
  publishedCount: number;
  onContinue: () => void;
  onMakeVideo: (directions: string) => void;
  onRecord: (file: File) => void;
  onUpload: (files: File[]) => void;
}) {
  const [mode, setMode] = useState<Mode>("spoken");
  const [situation, setSituation] = useState("");
  const [message, setMessage] = useState("");
  const [uploadError, setUploadError] = useState("");
  const shots = mode === "quiet" ? quietShots : mode === "existing" ? existingShots : spokenShots;

  function chooseMode(next: Mode, note = "") {
    setMode(next);
    setMessage(note);
  }

  function adapt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = situation.trim();
    const lower = value.toLowerCase();
    if (/loud|nois|can't speak|cannot speak|quiet|no talking|no voice/.test(lower)) {
      chooseMode("quiet", "Noisy day? Here’s a three-shot version with text on screen and no talking.");
    } else if (/already|clips|footage|recorded/.test(lower)) {
      chooseMode("existing", "Use what you have. This plan starts with your clearest existing rep.");
    } else if (value) {
      chooseMode("spoken", `Got it: ${value}. Keep the idea short, then film one clear rep.`);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 md:mb-10">
        <div>
          <p className="kicker">Today · Fitness creator</p>
          <h1 className="mt-4 text-5xl md:text-7xl">One useful video.</h1>
          <p className="mt-3 text-lg text-muted-foreground">
            Good morning, {name}. Here’s one idea you can film today.
          </p>
        </div>
        <p className="font-ui text-sm text-muted-foreground">Your first 30 days start with one post.</p>
      </div>

      {draft && (
        <section className="mb-6 flex flex-col gap-4 border-2 border-foreground bg-primary p-5 sm:flex-row sm:items-center sm:justify-between md:p-7" aria-label="Continue your draft">
          <div>
            <p className="font-ui text-xs font-bold uppercase tracking-widest">Your unfinished edit · continue first</p>
            <h2 className="mt-2 text-2xl">{draft.title}</h2>
            <p className="mt-1 text-sm">{draft.files.length} source {draft.files.length === 1 ? "clip" : "clips"} · in this session</p>
          </div>
          <Button variant="destructive" size="lg" onClick={onContinue}>
            Continue editing <ArrowRight />
          </Button>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(270px,0.65fr)]">
        <section className="border border-foreground/15 bg-card p-5 md:p-8" aria-labelledby="today-idea-title">
          <p className="kicker"><Lightbulb className="size-4" /> Today’s idea · 5 minutes to film</p>
          <h2 id="today-idea-title" className="mt-5 max-w-2xl text-3xl md:text-5xl">
            The squat cue that helps beginners feel steady.
          </h2>
          <blockquote className="mt-5 border-l-4 border-primary pl-4 text-lg font-semibold">
            “A squat feels steadier when your feet are set first.”
          </blockquote>

          <form className="mt-7 border-t pt-5" onSubmit={adapt}>
            <label className="font-ui text-sm font-semibold" htmlFor="today-situation">
              Has your situation changed?
            </label>
            <p className="mt-1 text-sm text-muted-foreground">Tell Twinkle what you can film today, and the shot plan will adjust.</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                id="today-situation"
                className="min-h-11 min-w-0 flex-1 border bg-background px-3 text-sm"
                placeholder="e.g. Too loud to record, or I already have clips"
                value={situation}
                onChange={(event) => setSituation(event.target.value)}
              />
              <Button type="submit" variant="outline">Update my idea</Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Quick filming situations">
              <Button type="button" size="sm" variant={mode === "quiet" ? "default" : "outline"} onClick={() => chooseMode("quiet", "Noisy day? Here’s a three-shot version with text on screen and no talking.")}>Too loud to record</Button>
              <Button type="button" size="sm" variant={mode === "existing" ? "default" : "outline"} onClick={() => chooseMode("existing", "Use what you have. This plan starts with your clearest existing rep.")}>I already have clips</Button>
            </div>
            {message && <p className="mt-3 text-sm" role="status">{message}</p>}
          </form>

          <div className="mt-6 grid gap-3 border-t pt-5">
            <h3 className="font-ui text-xs font-bold uppercase tracking-widest">Your {mode === "quiet" ? "silent" : mode === "existing" ? "existing-footage" : "spoken"} shot plan</h3>
            {shots.map(([time, cue]) => (
              <div key={time} className="grid grid-cols-[72px_1fr] gap-3 text-sm">
                <span className="font-ui text-xs font-semibold text-muted-foreground">{time}</span>
                <p>{cue}</p>
              </div>
            ))}
          </div>

          <Button className="mt-7 w-full justify-between sm:w-auto" size="lg" onClick={() => onMakeVideo(directionsFor(mode))}>
            Make this video <ArrowRight />
          </Button>
        </section>

        <div className="grid content-start gap-6">
          <section className="bg-secondary p-5 md:p-6" aria-labelledby="recording-actions-title">
            <h2 id="recording-actions-title" className="text-2xl">Ready when you are.</h2>
            <p className="mt-2 text-sm">Record a new take or bring footage you already have. Your files stay on this device.</p>
            <div className="mt-5 grid gap-3">
              <Camera disabled={false} label="Record a take" onCapture={onRecord} />
              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 border border-foreground bg-card px-4 py-3 font-ui text-sm font-semibold transition-colors hover:bg-background has-focus-visible:outline-2">
                <Upload className="size-4" aria-hidden />
                Upload footage
                <input
                  className="sr-only"
                  type="file"
                  accept="video/*"
                  multiple
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = "";
                    if (!files.length) return;
                    const selected = files.slice(0, 6);
                    if (files.length > 6) setUploadError("You can add up to six clips to one local draft.");
                    else setUploadError("");
                    onUpload(selected);
                  }}
                />
              </label>
            </div>
            {uploadError && <p className="mt-2 text-sm" role="status">{uploadError}</p>}
            <p className="mt-3 text-xs text-muted-foreground">Up to 6 clips · local preview · no cloud upload</p>
          </section>

          <section className="border border-foreground/15 bg-card p-5 md:p-6" aria-labelledby="challenge-summary-title">
            <div className="flex items-center justify-between gap-3">
              <p className="kicker"><Sparkles className="size-4" /> 30-day challenge</p>
              <span className="font-ui text-xs font-semibold">Day {Math.min(30, publishedCount + 1)} / 30</span>
            </div>
            <h2 id="challenge-summary-title" className="mt-4 text-2xl">Build your posting habit one Reels at a time.</h2>
            <Progress value={(publishedCount / 30) * 100} className="mt-5 h-2" aria-label={`${publishedCount} of 30 challenge posts published`} />
            <p className="mt-3 flex items-center gap-2 text-sm"><Check className="size-4" aria-hidden />{publishedCount} of 30 posts marked published</p>
            <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="size-3.5" aria-hidden />Your post history stays with your project.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
