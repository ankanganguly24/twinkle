"use client";

import { useSyncExternalStore, useState } from "react";
import { genUploader } from "uploadthing/client";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeSourceFile, validateSourceFile, videoTypes } from "./media-input";
import type { MediaRouter } from "./upload-router";

const { uploadFiles } = genUploader<MediaRouter>();
const claimResponse = z.object({
  upload: z.object({ id: z.string() }),
  projectId: z.string(),
  endpoint: z.enum(["privateMedia", "publicMedia"]),
});

function readPublicUpload() {
  return new URLSearchParams(window.location.search).get("public") === "1";
}

function readPairingLink() {
  try { return decodeURIComponent(window.location.hash.slice(1)); }
  catch { return ""; }
}

function subscribeToPairingLink(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function MobileUploader() {
  const linkGrant = useSyncExternalStore(subscribeToPairingLink, readPairingLink, () => "");
  const publicUpload = useSyncExternalStore(subscribeToPairingLink, readPublicUpload, () => false);
  const [manualGrant, setGrant] = useState("");
  const grant = linkGrant || manualGrant;
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const fileError = file ? validateSourceFile(file) : null;

  async function upload() {
    if (!file || !grant.trim() || busy || fileError || (publicUpload && !consent)) return;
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
            ...(publicUpload && consent ? { publicConsent: true } : {}),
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
      if (claim.endpoint === "publicMedia" && (!publicUpload || !consent))
        throw new Error("Open the original QR link to confirm a public upload.");
      await uploadFiles(claim.endpoint, {
        files: [file],
        input: { projectId: claim.projectId, uploadId: claim.upload.id },
        headers: { "x-twinkle-upload-grant": token },
      });
      setStatus("Video received. Return to Twinkle on your other device to see when it’s ready.");
      window.location.hash = "";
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
        <p className="kicker">Twinkle · phone upload</p>
        <h1 className="text-4xl">Send a clip to your project.</h1>
        {!linkGrant && <label className="grid gap-2 text-sm font-semibold">One-time upload grant
          <textarea className="min-h-24 border bg-background p-3 font-mono text-xs" value={manualGrant} onChange={(event) => setGrant(event.target.value)} autoComplete="off" />
        </label>}
        <label className="grid gap-2 text-sm font-semibold">Choose a video
          <Input type="file" accept={videoTypes.join(",")} onChange={(event) => { const picked = event.target.files?.[0]; setFile(picked ? normalizeSourceFile(picked) : null); }} />
        </label>
        {publicUpload && <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)} className="mt-1" />
          I agree that anyone with the link can access this video until Twinkle deletes it after seven days.
        </label>}
        <Button disabled={busy || !grant.trim() || !file || !!fileError || (publicUpload && !consent)} onClick={() => void upload()}>{busy ? "Uploading…" : publicUpload ? "Upload publicly" : "Upload privately"}</Button>
        {fileError && <p role="alert" className="text-sm">{fileError}</p>}
        {error && <p role="alert" className="border border-primary bg-secondary p-3 text-sm">{error}</p>}
        {status && <p role="status" className="text-sm">{status}</p>}
      </div>
    </main>
  );
}
