"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { captionDisplay } from "@/features/editor/caption-display";
import { captionPosition, isDesignedCaption } from "@/features/editor/caption-presets";
import { CaptionLine } from "./caption-line";
import { requestAssetPlayback } from "@/features/media/media-client";

export type PreviewRange = { assetId: string; startMs: number; endMs: number };
export type PreviewCaption = {
  id: string; startMs: number; endMs: number; text: string;
  words?: { text: string; startMs: number; endMs: number }[];
  mode?: "line" | "word" | "highlight";
  position?: "top" | "center" | "bottom";
  style?: { preset?: string; animation?: "none" | "fade" | "pop" };
};
export type PreviewAudio = { id: string; assetId: string; startMs: number; endMs: number; kind: "music" | "effects" | "voice" };

export function FirstCutPreview({ projectId, ranges, captions, zooms, title, audio = [] }: {
  projectId: string;
  ranges: PreviewRange[];
  captions: PreviewCaption[];
  zooms: { startMs: number; endMs: number; style?: { size?: number } }[];
  audio?: PreviewAudio[];
  title?: { text: string; startMs: number; endMs: number };
}) {
  const video = useRef<HTMLVideoElement>(null);
  const audioRefs = useRef(new Map<string, HTMLAudioElement>());
  const position = useRef(0);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadVersion, setLoadVersion] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const assetId = ranges[0]?.assetId;
  const total = ranges.reduce((sum, range) => sum + range.endMs - range.startMs, 0);
  const activeRange = ranges[activeIndex];
  const url = activeRange ? urls[activeRange.assetId] : undefined;
  const pendingOffset = useRef(0);

  useEffect(() => {
    if (!assetId) return;
    let current = true;
    const uniqueIds = [...new Set([...ranges.map((range) => range.assetId), ...audio.map((track) => track.assetId)])];
    void Promise.all(uniqueIds.map(async (id) => [id, (await requestAssetPlayback(projectId, id)).url] as const)).then(entries => {
      if (current) { setUrls(Object.fromEntries(entries)); setError(""); }
    }, () => { if (current) setError("Couldn’t load the footage."); });
    return () => { current = false; };
  }, [assetId, projectId, ranges, audio, retry]);

  const syncAudio = useCallback((atMs: number, shouldPlay: boolean) => {
    for (const track of audio) {
      const element = audioRefs.current.get(track.id);
      if (!element) continue;
      const inside = atMs >= track.startMs && atMs < track.endMs;
      if (!inside || !shouldPlay || !urls[track.assetId]) { element.pause(); continue; }
      const offset = Math.max(0, (atMs - track.startMs) / 1000);
      if (Math.abs(element.currentTime - offset) > 0.35) element.currentTime = offset;
      if (element.paused) void element.play().catch(() => setError("Couldn’t play the timeline audio."));
    }
  }, [audio, urls]);

  function seek(ms: number) {
    if (!video.current) return;
    let rest = Math.min(total - 1, Math.max(0, ms));
    for (const [index, range] of ranges.entries()) {
      const length = range.endMs - range.startMs;
      if (rest < length) {
        position.current = index;
        pendingOffset.current = rest;
        if (activeIndex !== index) setActiveIndex(index);
        else video.current.currentTime = (range.startMs + rest) / 1000;
        setTime(total ? Math.min(total - 1, ms) : 0);
        syncAudio(ms, playing);
        return;
      }
      rest -= length;
    }
  }

  useEffect(() => {
    const el = video.current;
    if (!playing || !el) return;
    let frame = 0;
    function tick() {
      if (!el) return;
      const index = position.current;
      const range = ranges[index];
      if (!range) { el.pause(); return; }
      const ms = el.currentTime * 1000;
      const offset = ranges.slice(0, index).reduce((n, c) => n + c.endMs - c.startMs, 0);
      if (ms >= range.endMs) {
        const next = ranges[index + 1];
        if (!next) { el.pause(); setTime(total); return; }
        position.current = index + 1;
        pendingOffset.current = 0;
        setActiveIndex(index + 1);
      } else if (ms >= range.startMs) {
        setTime(offset + ms - range.startMs);
        syncAudio(offset + ms - range.startMs, true);
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [activeIndex, playing, ranges, total, syncAudio]);

  const cueIndex = captions.findIndex(item => time >= item.startMs && time < item.endMs);
  const cue = captions[cueIndex];
  const caption = cue && captionDisplay(cue, time);
  const zoom = zooms.find(item => item.startMs <= time && time < item.endMs);
  const scale = zoom ? 1 + (((zoom.style?.size ?? 120) / 100) - 1) * Math.min(1, (time - zoom.startMs) / 250, (zoom.endMs - time) / 250) : 1;
  const preset = cue?.style?.preset;
  const captionPlacement = captionPosition(preset, cue?.position, cueIndex);
  const scrollPercent = cue ? -9 + 18 * (time - cue.startMs) / Math.max(1, cue.endMs - cue.startMs) : 0;
  const captionPositionClass = captionPlacement === "top" ? "top-[10%]" : captionPlacement === "center" ? "top-1/2 -translate-y-1/2" : "bottom-[15%]";
  if (!assetId || !total || !activeRange) return null;
  return (
    <div className="grid gap-3">
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[min(100%,36svh)] overflow-hidden bg-foreground text-background">
        {audio.map((track) => urls[track.assetId] && <audio key={track.id} ref={(element) => {
          if (element) audioRefs.current.set(track.id, element);
          else audioRefs.current.delete(track.id);
        }} src={urls[track.assetId]} preload="auto" aria-label={track.kind === "music" ? "Timeline background music" : "Timeline sound effect"} />)}
        {url && <video ref={video} key={`${activeRange.assetId}-${loadVersion}`} src={url} playsInline preload="metadata" aria-label="Edited video preview"
          onLoadedMetadata={(event) => {
            const el = event.currentTarget;
            el.currentTime = (activeRange.startMs + pendingOffset.current) / 1000;
            if (playing) { void el.play().catch(() => setError("Couldn’t play the preview.")); syncAudio(time, true); }
          }} onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); syncAudio(time, false); }}
          onEnded={() => setPlaying(false)} onError={() => setError("Preview stopped loading.")}
          className="size-full object-contain" style={{ transform: `scale(${scale})` }} />}
        {title && time >= title.startMs && time < title.endMs && <p className="absolute inset-x-3 top-[10%] text-center font-bold [text-shadow:0_1px_4px_var(--color-foreground)]">{title.text}</p>}
        {cue && caption?.length ? <div className={`pointer-events-none absolute inset-x-2 text-center ${isDesignedCaption(preset) ? "text-[clamp(1rem,2.3vw,2rem)]" : "text-sm"} ${captionPositionClass}`}>
          <div key={cue.id} className={`${cue.style?.animation === "fade" ? "caption-fade" : cue.style?.animation === "pop" ? "caption-pop" : ""} ${preset === "scroll" ? "caption-scroll" : ""}`}
            style={preset === "scroll" ? { "--caption-scroll-offset": `${scrollPercent}%` } as CSSProperties : undefined}>
            <CaptionLine preset={preset} words={caption} />
          </div>
        </div> : null}
      </div>
      {error ? <div className="flex items-center gap-2">
        <p role="alert">{error}</p><Button variant="outline" onClick={() => { setError(""); setUrls({}); setLoadVersion(v => v + 1); setRetry(v => v + 1); }}>Reload preview</Button>
      </div> : <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" aria-label={playing ? "Pause preview" : "Play edited preview"} disabled={!url} onClick={() => {
          const el = video.current;
          if (!el) return;
          if (!el.paused) el.pause();
          else {
            if (time >= total - 50) seek(0);
            void el.play().catch(() => setError("Couldn’t play the preview."));
          }
        }}>{playing ? <Pause aria-hidden /> : <Play aria-hidden />}</Button>
        <input className="min-w-16 flex-1 accent-primary" aria-label="Preview position" type="range"
          min={0} max={total} step={10} value={time} onChange={event => seek(Number(event.target.value))} />
        <span className="text-xs tabular-nums">{(time / 1000).toFixed(1)} / {(total / 1000).toFixed(1)}s</span>
      </div>}
    </div>
  );
}
