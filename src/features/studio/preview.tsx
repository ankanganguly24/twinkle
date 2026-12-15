"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Film, Trash2, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Camera } from "./camera";
import { PublicUpload } from "./public-upload";
import { EditBrief } from "./edit-brief";

type Clip = { src: string; name: string; size: number; file: File };
export function Preview({
  onFindIdea,
  incomingFiles,
  onIncomingFilesConsumed,
  onClipsChange,
  directions,
  onDirectionsChange,
  onFilesChange,
}: {
  onFindIdea: () => void;
  incomingFiles: File[] | null;
  onIncomingFilesConsumed: () => void;
  onClipsChange: (files: { name: string; size: number }[]) => void;
  directions: string;
  onDirectionsChange: (value: string) => void;
  onFilesChange: (files: File[]) => void;
}) {
  const [clips, setClips] = useState<Clip[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const currentClips = useRef<Clip[]>([]);
  const lastIncomingFiles = useRef<File[] | null>(null);
  useEffect(
    () => () => {
      for (const clip of currentClips.current) URL.revokeObjectURL(clip.src);
    },
    [],
  );

  const updateClips = useCallback(
    (files: File[], append = false, persist = true) => {
      const previous = currentClips.current;
      const preserved = append ? previous : [];
      if (
        preserved.length + files.length > 6 ||
        files.some((file) => !file.type.startsWith("video/"))
      ) {
        setError("Choose up to six video clips.");
        return;
      }
      const next = [
        ...preserved,
        ...files.map((file) => ({
          src: URL.createObjectURL(file),
          name: file.name,
          size: file.size,
          file,
        })),
      ];
      if (!append) for (const clip of previous) URL.revokeObjectURL(clip.src);
      currentClips.current = next;
      setClips(next);
      setIndex(preserved.length);
      setError("");
      onClipsChange(next.map(({ name, size }) => ({ name, size })));
      if (persist) onFilesChange(next.map((clip) => clip.file));
    },
    [onClipsChange, onFilesChange],
  );

  useEffect(() => {
    if (!incomingFiles || lastIncomingFiles.current === incomingFiles) return;
    lastIncomingFiles.current = incomingFiles;
    updateClips(incomingFiles, false, false);
    onIncomingFilesConsumed();
  }, [incomingFiles, onIncomingFilesConsumed, updateClips]);
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div
        className="flex flex-wrap justify-center gap-2"
        aria-label="Start a take"
      >
        <Button type="button" variant="outline" onClick={onFindIdea}>
          <Lightbulb />
          Help me find an idea
        </Button>
        <Camera
          disabled={clips.length === 6}
          onCapture={(file) => updateClips([file], true)}
        />
        <label className="bg-primary text-foreground cursor-pointer py-3 px-5 font-ui font-semibold text-sm has-focus-visible:outline-2">
          {clips.length ? "Replace clips" : "Upload"}
          <input
            className="sr-only"
            type="file"
            multiple
            accept="video/*"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) updateClips(files);
            }}
          />
        </label>
      </div>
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

      {error && <p role="alert">{error}</p>}
      <p className="text-xs">
        Local preview · Cloud upload requires your permission
      </p>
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
            onClick={() => updateClips([])}
          >
            <Trash2 />
          </Button>
        </div>
      )}
      {clips.map((clip, i) => <div key={clip.src} hidden={i !== index} className="w-full max-w-xl"><PublicUpload file={clip.file} /></div>)}
      <div className="w-full max-w-xl">
        <EditBrief value={directions} onChange={onDirectionsChange} />
      </div>
    </div>
  );
}
