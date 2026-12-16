"use client";

import { useEffect, useRef, useState } from "react";
import { Film } from "lucide-react";
import { listProjectAssets, requestAssetPlayback } from "@/features/media/media-client";

export function ProjectPreview({ projectId, title, localFile, mediaCount }: {
  projectId: string;
  title: string;
  localFile?: File;
  mediaCount: number;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (localFile) {
      const src = URL.createObjectURL(localFile);
      void Promise.resolve().then(() => setUrl(src));
      return () => URL.revokeObjectURL(src);
    }
    if (!mediaCount || !frame.current) return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void listProjectAssets(projectId).then(async ({ assets }) => {
        const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/"));
        if (!active) return;
        if (!asset) {
          setUnavailable(true);
          return;
        }
        const playback = await requestAssetPlayback(projectId, asset.id);
        if (active) setUrl(playback.url);
      }).catch(() => { if (active) setUnavailable(true); });
    });
    observer.observe(frame.current);
    return () => { active = false; observer.disconnect(); };
  }, [localFile, mediaCount, projectId]);

  return <div ref={frame} className="grid aspect-video w-40 max-w-full place-items-center overflow-hidden border bg-secondary">
    {url && !unavailable ?
      <video src={url} aria-label={`Preview of ${title}`} controls playsInline preload="metadata" className="h-full w-full bg-foreground object-contain" onError={() => setUnavailable(true)} /> :
      <div className="grid justify-items-center gap-1 text-xs text-muted-foreground">
        <Film className="size-4" aria-hidden />
        {unavailable ? "Preview unavailable" : mediaCount || localFile ? "Loading preview…" : "No video yet"}
      </div>}
  </div>;
}
