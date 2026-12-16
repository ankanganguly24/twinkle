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
  const [cloudUrl, setCloudUrl] = useState("");
  const [localUrl, setLocalUrl] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "empty" | "unavailable">("loading");
  useEffect(() => {
    if (!localFile) return;
    const src = URL.createObjectURL(localFile);
    let active = true;
    void Promise.resolve().then(() => { if (active) setLocalUrl(src); });
    return () => {
      active = false;
      URL.revokeObjectURL(src);
    };
  }, [localFile]);
  useEffect(() => {
    let active = true;
    if (localFile) return () => { active = false; };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void listProjectAssets(projectId).then(async ({ assets }) => {
        const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/"));
        if (!active) return;
        if (!asset) {
          setState("empty");
          return;
        }
        const playback = await requestAssetPlayback(projectId, asset.id);
        if (active) {
          setCloudUrl(playback.url);
          setState("ready");
        }
      }).catch(() => { if (active) setState("unavailable"); });
    });
    if (frame.current) observer.observe(frame.current);
    return () => { active = false; observer.disconnect(); };
  }, [localFile, mediaCount, projectId]);

  const url = localFile ? localUrl : cloudUrl;
  return <div ref={frame} className="grid aspect-video w-40 max-w-full place-items-center overflow-hidden border bg-secondary">
    {url && (localFile || state === "ready") ?
      <video src={url} aria-label={`Preview of ${title}`} controls playsInline preload="metadata" className="h-full w-full bg-foreground object-contain" onError={() => setState("unavailable")} /> :
      <div className="grid justify-items-center gap-1 text-xs text-muted-foreground">
        <Film className="size-4" aria-hidden />
        {state === "empty" ? "No video yet" : state === "unavailable" ? "Preview unavailable" : "Loading preview…"}
      </div>}
  </div>;
}
