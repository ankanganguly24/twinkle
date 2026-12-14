"use client";

import { useRef, useState } from "react";
import {
  AudioLines,
  Captions,
  ImagePlus,
  Pause,
  Play,
  Scissors,
  Volume2,
  VolumeX,
} from "lucide-react";

const versions = {
  Original: "/squat-original.mp4",
  Edited: "/squat-demo.mp4",
} as const;
type Version = keyof typeof versions;

export function VideoComparison() {
  const video = useRef<HTMLVideoElement>(null);
  const [version, setVersion] = useState<Version>("Edited");
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState(false);

  return (
    <section
      className="comparison-section bg-foreground text-card"
      id="the-edit"
      aria-labelledby="comparison-title"
    >
      <div className="wrap comparison-layout py-16 md:py-24">
        <div>
          <p className="kicker">Before and after · Fitness demo</p>
          <h2 id="comparison-title" className="my-5 max-w-xl">
            One take. A cleaner fitness tip.
          </h2>
          <p className="max-w-md text-lg text-card/75">
            Listen to the original squat lesson, then watch the shorter cut with
            the creator’s voice out front.
          </p>
          <ul className="mt-8 grid max-w-md gap-3 border-t border-card/25 pt-5 font-ui text-sm text-card/85">
            <li className="flex items-center gap-3">
              <Scissors className="size-4 text-primary" aria-hidden />
              Trimmed the opening setup
            </li>
            <li className="flex items-center gap-3">
              <Captions className="size-4 text-primary" aria-hidden />
              Timed text highlights the spoken cue
            </li>
            <li className="flex items-center gap-3">
              <ImagePlus className="size-4 text-primary" aria-hidden />A still
              from the creator’s footage appears on cue
            </li>
            <li className="flex items-center gap-3">
              <AudioLines className="size-4 text-primary" aria-hidden />
              Music drops under the voice
            </li>
          </ul>
        </div>
        <figure
          className="min-w-0"
          aria-label="Original and edited versions of a squat lesson"
        >
          <div className="comparison-player">
            <div className="comparison-frame">
              <video
                key={version}
                ref={video}
                className="size-full object-contain"
                src={versions[version]}
                poster="/squat-demo.webp"
                preload="none"
                playsInline
                muted={muted}
                aria-label={version + " squat demo"}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onError={() => setError(true)}
              />
              <span className="comparison-count">
                {version === "Edited" ? "Edited demo" : "Original"}
              </span>
            </div>
          </div>
          <div className="comparison-controls font-ui text-xs sm:text-sm">
            <button
              className="compare-control"
              type="button"
              disabled={error}
              aria-label={playing ? "Pause comparison" : "Play comparison"}
              onClick={() => {
                const player = video.current;
                if (!player) return;
                if (player.paused)
                  void player.play().catch((error: unknown) => {
                    if (!(
                      error instanceof DOMException &&
                      error.name === "AbortError"
                    ))
                      setError(true);
                  });
                else player.pause();
              }}
            >
              {playing ? (
                <Pause className="size-4" />
              ) : (
                <Play className="size-4" />
              )}
            </button>
            <div
              className="flex items-stretch"
              role="group"
              aria-label="Footage version"
            >
              {(["Original", "Edited"] as const).map((name) => (
                <button
                  className="compare-choice"
                  type="button"
                  key={name}
                  aria-pressed={version === name}
                  onClick={() => {
                    if (version === name) return;
                    setVersion(name);
                    setPlaying(false);
                    setError(false);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            <button
              className="compare-control"
              type="button"
              aria-label="Mute comparison"
              aria-pressed={muted}
              onClick={() => setMuted(!muted)}
            >
              {muted ? (
                <VolumeX className="size-4" />
              ) : (
                <Volume2 className="size-4" />
              )}
            </button>
          </div>
          <figcaption className="mt-3 font-ui text-xs text-card/75">
            {error && (
              <span role="alert">
                The clip couldn’t play. Try the other version or download the
                demo.{" "}
              </span>
            )}
            Manually assembled from{" "}
            <a
              className="underline underline-offset-4"
              href="https://commons.wikimedia.org/wiki/File:Squats_Wikipedia.webm"
            >
              Squats Wikipedia by CRiles23
            </a>
            . Cropped, trimmed and mixed.{" "}
            <a
              className="underline underline-offset-4"
              href="https://creativecommons.org/licenses/by-sa/3.0/"
            >
              CC BY-SA 3.0
            </a>
            .
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
