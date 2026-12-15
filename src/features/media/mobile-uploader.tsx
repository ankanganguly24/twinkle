"use client";

import { useState } from "react";
import { genUploader } from "uploadthing/client";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MediaRouter } from "./upload-router";

const { uploadFiles } = genUploader<MediaRouter>();
const claimResponse = z.object({
  upload: z.object({ id: z.string() }),
  projectId: z.string(),
  endpoint: z.literal("privateMedia"),
});

export function MobileUploader() {
  const [grant, setGrant] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function upload() {
    if (!file || !grant.trim() || busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const token = grant.trim();
      const [sessionId] = token.split(".");
      const response = await fetch(
        `/api/mobile-upload-sessions/${encodeURIComponent(sessionId)}/claim`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grant: token,
            file: { name: file.name, size: file.size, type: file.type, purpose: "source" },
          }),
        },
      );
      const data: unknown = await response.json();
      if (!response.ok) {
        const result = z.object({ error: z.string() }).safeParse(data);
        throw new Error(result.success ? result.data.error : "This pairing code is invalid or expired.");
      }
      const claim = claimResponse.parse(data);
      await uploadFiles(claim.endpoint, {
        files: [file],
        input: { projectId: claim.projectId, uploadId: claim.upload.id },
        headers: { "x-twinkle-upload-grant": token },
      });
      setStatus("Upload complete. Return to Twinkle on your other device.");
      setGrant("");
      setFile(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Upload failed. Try again with a current pairing code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="paper min-h-svh py-12">
      <div className="mx-auto grid w-[90%] max-w-xl gap-5 border bg-card p-5 md:p-8">
        <p className="kicker">Twinkle · private media</p>
        <h1 className="text-4xl">Send a clip to your project.</h1>
        <p className="text-sm text-muted-foreground">Enter the one-time grant shown in your signed-in Projects page. It only allows one upload to that project and expires after ten minutes.</p>
        <label className="grid gap-2 text-sm font-semibold">One-time upload grant
          <textarea className="min-h-24 border bg-background p-3 font-mono text-xs" value={grant} onChange={(event) => setGrant(event.target.value)} autoComplete="off" />
        </label>
        <label className="grid gap-2 text-sm font-semibold">Choose a video
          <Input type="file" accept="video/mp4,video/quicktime,video/webm,audio/mpeg,audio/wav" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </label>
        <Button disabled={busy || !grant.trim() || !file} onClick={() => void upload()}>{busy ? "Uploading…" : "Upload privately"}</Button>
        {error && <p role="alert" className="border border-primary bg-secondary p-3 text-sm">{error}</p>}
        {status && <p role="status" className="text-sm">{status}</p>}
      </div>
    </main>
  );
}
