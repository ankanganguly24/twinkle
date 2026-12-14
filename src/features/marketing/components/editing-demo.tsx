"use client";

import Image from "next/image";
import { useState } from "react";
import { ImagePlus, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";

const sourceCue = 6;
const openingTrim = 2;
const beats = [
  {
    label: "Before the phrase",
    caption: "Here’s what happened on my run.",
    time: 2,
  },
  { label: "At the phrase", caption: "I scraped my knee…", time: sourceCue },
  {
    label: "Back to camera",
    caption: "…and walked the rest of the way.",
    time: 8,
  },
];

export function EditingDemo() {
  const [shortened, setShortened] = useState(false);
  const [beat, setBeat] = useState(1);
  const current = beats[beat];
  const time = current.time - (shortened ? openingTrim : 0);
  return (
    <section
      className="bg-secondary py-16 md:py-24"
      aria-labelledby="editing-title"
    >
      <div className="wrap">
        <p className="kicker">Timed visual · Sample</p>
        <h2 id="editing-title" className="mt-5">
          Follow my directions.
        </h2>
        <p className="mt-4 max-w-xl text-lg">
          Attach a photo to a spoken moment. Shorten the opening and the photo
          still appears on the same words.
        </p>
        <div className="editing-desk mt-8">
          <div className="editing-picture relative overflow-hidden bg-foreground text-card">
            <Image
              fill
              src={beat === 1 ? "/knee-photo.webp" : "/squat-demo.webp"}
              sizes="(max-width: 767px) 90vw, 600px"
              alt={
                beat === 1
                  ? "Sample knee photo shown at the phrase"
                  : "Sample fitness creator on camera"
              }
              className="object-cover"
            />
            <p className="absolute left-4 top-4 bg-foreground px-3 py-2 font-ui text-xs text-card">
              {beat === 1 ? "Photo cutaway" : "Creator on camera"}
            </p>
            <div className="absolute inset-x-0 bottom-0 flex justify-between gap-2 bg-foreground/90 px-4 py-3">
              <strong>{current.caption}</strong>
              <span className="font-ui text-xs">0:0{time}</span>
            </div>
          </div>
          <div className="flex flex-col justify-center bg-card p-5 sm:p-8">
            <div className="grid grid-cols-[64px_1fr] items-center gap-3">
              <div className="relative aspect-square overflow-hidden">
                <Image
                  fill
                  src="/knee-photo.webp"
                  alt="Attached sample knee photo"
                  sizes="64px"
                  className="object-cover"
                />
              </div>
              <div>
                <p className="flex items-center gap-2 font-ui text-xs font-semibold">
                  <ImagePlus className="size-4" aria-hidden />
                  knee-photo.webp
                </p>
                <p className="mt-1">
                  “Show this when I say I scraped my knee, then go back to me.”
                </p>
              </div>
            </div>
            <div
              className="mt-5 flex flex-wrap gap-2"
              role="group"
              aria-label="Preview moments"
            >
              {beats.map(({ label }, index) => (
                <Button
                  variant={beat === index ? "default" : "outline"}
                  key={label}
                  type="button"
                  aria-pressed={beat === index}
                  onClick={() => setBeat(index)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              className="mt-4 w-fit"
              aria-pressed={shortened}
              onClick={() => {
                setShortened(!shortened);
                setBeat(1);
              }}
            >
              <Scissors />
              {shortened ? "Restore opening" : "Shorten opening by 2s"}
            </Button>
            <p className="mt-3 text-sm" role="status">
              {shortened
                ? "The photo moved to 0:04 and still appears on ‘I scraped my knee’."
                : "The photo appears at 0:06, when the creator says ‘I scraped my knee’."}
            </p>
            <p className="mt-3 font-ui text-xs">
              <a
                className="underline underline-offset-4"
                href="https://www.pexels.com/photo/hands-applying-adhesive-plaster-on-the-knee-6188612/"
              >
                Photo by cottonbro studio
              </a>{" "}
              ·{" "}
              <a
                className="underline underline-offset-4"
                href="https://www.pexels.com/license/"
              >
                Pexels license
              </a>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
