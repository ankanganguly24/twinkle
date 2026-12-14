"use client";
import { useEffect, useState } from "react";
import { Film, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
type Clip = { src: string; name: string };
export function Preview() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      clips.forEach((clip) => URL.revokeObjectURL(clip.src));
    },
    [clips],
  );
  return (
    <div className="flex flex-col items-center gap-5 w-full">
      <div className="bg-foreground aspect-[9/16] w-[min(265px,65vw,39vh)] text-card flex flex-col justify-center items-center gap-4 shadow-xl">
        {clips.length ? (
          <video
            key={clips[index].src}
            className="w-full h-full object-contain"
            playsInline
            controls
            onError={() =>
              setError("This browser cannot play that clip. Try an H.264 MP4.")
            }
            src={clips[index].src}
            onEnded={() => {
              if (index + 1 < clips.length) setIndex(index + 1);
            }}
          />
        ) : (
          <>
            <Film size={34} />
            <p className="text-sm">9:16 preview</p>
          </>
        )}
      </div>
      <label className="bg-primary text-foreground cursor-pointer py-3 px-5 font-ui font-semibold text-sm has-focus-visible:outline-2">
        {clips.length ? "Replace clips" : "Add footage"}
        <input
          className="sr-only"
          type="file"
          multiple
          accept="video/*"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!files.length) return;
            if (
              files.length > 6 ||
              files.some((f) => !f.type.startsWith("video/"))
            ) {
              setError("Choose up to six video clips.");
              return;
            }
            setIndex(0);
            setError("");
            setClips(
              files.map((f) => ({ src: URL.createObjectURL(f), name: f.name })),
            );
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <p className="text-xs">Local preview only · Clips stay on this device</p>
      {clips.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          {clips.map((clip, i) => (
            <Button
              key={clip.src}
              variant={i === index ? "default" : "outline"}
              title={clip.name}
              onClick={() => {
                setIndex(i);
                setError("");
              }}
            >
              Clip {i + 1}
            </Button>
          ))}
          <Button
            variant="ghost"
            aria-label="Clear clips"
            onClick={() => {
              setClips([]);
              setIndex(0);
              setError("");
            }}
          >
            <Trash2 />
          </Button>
        </div>
      )}
    </div>
  );
}
