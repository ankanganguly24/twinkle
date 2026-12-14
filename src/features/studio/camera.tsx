"use client";

import { useEffect, useRef, useState } from "react";
import { Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const recordingLimitMs = 60_000;

function CameraCapture({ onCapture }: { onCapture: (file: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  const [state, setState] = useState<
    "idle" | "connecting" | "ready" | "recording" | "saving"
  >("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function connect() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        "Browser recording is unavailable here. Upload a clip from your device instead.",
      );
      return;
    }
    setError("");
    setState("connecting");
    try {
      const captured = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 1280 },
        },
        audio: true,
      });
      if (!mounted.current || !video.current) {
        captured.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = captured;
      video.current.srcObject = captured;
      setState("ready");
    } catch {
      if (!mounted.current) return;
      setError(
        "Camera or microphone access failed. Check your permissions or upload a clip.",
      );
      setState("idle");
    }
  }

  function stop() {
    const active = recorder.current;
    if (active?.state !== "recording") return;
    clearTimeout(timer.current);
    setState("saving");
    active.stop();
  }

  function record() {
    if (!stream.current) return;
    const chunks: Blob[] = [];
    let failed = false;
    setError("");
    try {
      const type = [
        "video/mp4",
        "video/webm;codecs=vp8,opus",
        "video/webm",
      ].find((format) => MediaRecorder.isTypeSupported(format));
      const active = new MediaRecorder(
        stream.current,
        type
          ? { mimeType: type, videoBitsPerSecond: 2_500_000 }
          : { videoBitsPerSecond: 2_500_000 },
      );
      active.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      active.onerror = () => {
        clearTimeout(timer.current);
        if (!mounted.current) return;
        failed = true;
        setError(
          "Recording stopped before the take could be saved. Try again or upload a clip.",
        );
        setState("ready");
      };
      active.onstop = () => {
        clearTimeout(timer.current);
        if (!mounted.current || failed) return;
        if (!chunks.length) {
          setState("ready");
          setError("No video was recorded. Start a new take or upload a clip.");
          return;
        }
        const mimeType = chunks[0].type || active.mimeType;
        const extension = mimeType.startsWith("video/mp4") ? "mp4" : "webm";
        onCapture(
          new File(chunks, `Twinkle take.${extension}`, { type: mimeType }),
        );
      };
      recorder.current = active;
      active.start(250);
      setState("recording");
      timer.current = setTimeout(stop, recordingLimitMs);
    } catch {
      setError("Recording could not start. Try again or upload a clip.");
    }
  }

  return (
    <>
      <video
        ref={video}
        aria-label="Live camera preview"
        className="aspect-video w-full bg-foreground object-contain"
        muted
        autoPlay
        playsInline
      />
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {state === "ready" ? (
        <Button type="button" onClick={record}>
          Start recording
        </Button>
      ) : state === "recording" ? (
        <Button type="button" onClick={stop}>
          Stop and keep take
        </Button>
      ) : (
        <Button type="button" disabled={state !== "idle"} onClick={connect}>
          {state === "connecting"
            ? "Connecting…"
            : state === "saving"
              ? "Saving take…"
              : "Enable camera and microphone"}
        </Button>
      )}
    </>
  );
}

export function Camera({
  disabled,
  onCapture,
  label = "Record",
}: {
  disabled: boolean;
  onCapture: (file: File) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" type="button" disabled={disabled}>
          <Video />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Record a take</DialogTitle>
        <DialogDescription>
          Record up to 60 seconds. Close this window to discard an unfinished
          take. Video and audio stay on your device.
        </DialogDescription>
        <CameraCapture
          onCapture={(file) => {
            onCapture(file);
            setOpen(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
