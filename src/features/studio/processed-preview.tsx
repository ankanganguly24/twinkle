"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getEditorJob, loadEditorOutput, requestEditorJob } from "@/features/editor/editor-client";

export function ProcessedPreview({ projectId, revisionId }: { projectId: string; revisionId: string }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = Date.now() + 180_000;
    async function poll(jobId: string) {
      try {
        if (controller.signal.aborted) return;
        const job = await getEditorJob(projectId, jobId);
        if (controller.signal.aborted) return;
        if (job.state === "succeeded") {
          const response = await loadEditorOutput(projectId, jobId, controller.signal);
          const blob = await response.blob();
          if (controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        } else if (job.state === "queued" || job.state === "running") {
          if (Date.now() >= deadline) throw new Error("Preview is still processing.");
          timer = setTimeout(() => void poll(jobId), 1500);
        } else {
          throw new Error("Preview rendering failed.");
        }
      } catch {
        if (!controller.signal.aborted) setError("Couldn’t prepare the cleaned preview.");
      }
    }
    void requestEditorJob(projectId, "previews", { revisionId, format: "mp4", resolution: "360p" },
      `speech-preview-v1-${revisionId}${retry ? "-" + retry : ""}`)
      .then(job => poll(job.jobId), () => { if (!controller.signal.aborted) setError("Couldn’t start the cleaned preview."); });
    return () => {
      controller.abort();
      clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [projectId, revisionId, retry]);

  return url
    ? <video src={url} controls playsInline aria-label="Cleaned edited video preview" className="mx-auto max-h-[65svh] w-full object-contain" />
    : <div className="grid gap-3 border bg-secondary p-4 text-sm">
      <p role={error ? "alert" : "status"}>{error || "Preparing cleaned audio for your preview…"}</p>
      {error && <Button size="sm" variant="outline" className="justify-self-start" onClick={() => { setError(""); setRetry(crypto.randomUUID()); }}>Retry preview</Button>}
    </div>;
}
