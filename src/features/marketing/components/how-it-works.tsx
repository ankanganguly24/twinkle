"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Aperture, AudioLines, Clapperboard, Crosshair } from "lucide-react";
import { EditBrief } from "@/features/studio/edit-brief";

const stages = [
  {
    name: "Choose an idea",
    title: "Start with one thing to teach.",
    copy: "Pick a fitness topic or use a shot plan to decide what to film. Start with a hook, one thing to demonstrate and a takeaway.",
    image: "/gear.webp",
    status: "Shot planner · Available",
    screen: "One squat cue",
    detail: "Hook · If your first squat feels awkward, try this.",
    source: "Your first three shots",
  },
  {
    name: "Record or upload",
    title: "Bring a take into the studio.",
    copy: "Record a take or choose clips you already have. The example below shows the controls for the planned editing step.",
    image: "/squat-demo.webp",
    status: "Recording and local preview",
    screen: "Open with your tip",
    detail: "Talk to camera, then show the movement.",
    source: "Your take stays on this device",
  },
  {
    name: "Review and export",
    title: "Watch the cut before you post.",
    copy: "The planned editor opens on a draft you can review. Fix a caption, restore a cut or swap the music before downloading a vertical MP4.",
    image: "/squat-demo.webp",
    status: "Export · Planned",
    screen: "Ready for review",
    detail: "9:16 · English captions · Music under speech",
    source: "Reels and YouTube Shorts",
  },
];

function StagePhone({ index }: { index: number }) {
  const { image, status, screen, detail, source } = stages[index];
  return (
    <div className="stage-phone">
      <div className="relative aspect-[3/4] overflow-hidden">
        <Image fill src={image} alt="" sizes="300px" className="object-cover" />
        <span className="absolute inset-x-0 top-0 flex items-center justify-between bg-foreground/80 p-3 font-ui text-xs text-card">
          <Aperture className="size-4" aria-hidden />
          {status}
        </span>
        {index === 1 && (
          <Crosshair
            className="absolute inset-0 m-auto size-14 text-card drop-shadow"
            aria-hidden
          />
        )}
        <div className="absolute inset-x-0 bottom-0 bg-foreground/85 p-4 text-card">
          <strong className="block text-xl tracking-tight">{screen}</strong>
          <p className="mt-1 text-xs">{detail}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 bg-card p-3 font-ui text-xs">
        <AudioLines className="size-4 shrink-0" aria-hidden />
        {source}
      </div>
    </div>
  );
}

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const steps = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = steps.current;
    if (!list) return;
    const rows = Array.from(list.children);
    let frame = 0;

    function updateStage() {
      frame = 0;
      const readingLine = window.innerHeight * 0.45;
      const next = rows.findLastIndex(
        (row) => row.getBoundingClientRect().top <= readingLine,
      );
      setActive(Math.max(0, next));
    }

    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(updateStage);
    }

    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(scheduleUpdate);
    resize?.observe(list);
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    scheduleUpdate();
    return () => {
      cancelAnimationFrame(frame);
      resize?.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  return (
    <section
      id="how-it-works"
      className="wrap py-16 md:py-24"
      aria-labelledby="workflow-title"
    >
      <p className="kicker">How it works</p>
      <h2 id="workflow-title" className="mt-5 max-w-3xl">
        From fitness idea to finished Reel.
      </h2>
      <div className="mt-10 grid gap-x-16 md:grid-cols-2 md:mt-16">
        <ol ref={steps} className="border-t border-foreground/30">
          {stages.map(({ name, title, copy }, index) => (
            <li
              key={name}
              aria-current={index === active ? "step" : undefined}
              className="flex flex-col justify-center border-b border-foreground/30 py-8 md:min-h-64 md:py-12"
            >
              <span className="flex items-center gap-3 font-ui text-sm font-semibold">
                <span className="bg-primary px-2 py-1">0{index + 1}</span>
                {name}
              </span>
              <h3 className="my-4 text-[clamp(1.9rem,3vw,3rem)]">{title}</h3>
              <p className="max-w-md">{copy}</p>
              {index === 1 && <EditBrief sample />}
              <div className="mt-6 bg-secondary p-5 md:hidden">
                <StagePhone index={index} />
              </div>
            </li>
          ))}
        </ol>
        <div
          className="stage-backdrop hidden self-start md:sticky md:top-8 md:grid"
          role="group"
          aria-label={`Example ${stages[active].name.toLowerCase()} screen`}
        >
          <Clapperboard className="absolute right-5 top-5 size-5" aria-hidden />
          <StagePhone key={active} index={active} />
        </div>
      </div>
    </section>
  );
}
