"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cancelMobileUploadSession, createMobileUploadSession, getMediaCapabilities, getMobileUploadSession, type MediaCapabilities } from "@/features/media/media-client";
import { globalColors } from "@/lib/colors";

export function phoneUploadNeedsHostedSite() {
  return ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
}

export function PhoneUploadDialog({ projectId, onClose, onUploaded }: {
  projectId: string;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [grant, setGrant] = useState<Awaited<ReturnType<typeof createMobileUploadSession>> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [storage, setStorage] = useState<MediaCapabilities>();
  const [waiting, setWaiting] = useState("Waiting for your phone…");
  const local = phoneUploadNeedsHostedSite();
  const publicOnly = storage?.publicUploads && !storage.uploads;
  const url = grant ? new URL(`/mobile-upload${grant.visibility === "public" ? "?public=1" : ""}#${encodeURIComponent(grant.grant)}`, window.location.origin).href : "";

  useEffect(() => {
    if (local) return;
    let active = true;
    void getMediaCapabilities().then(next => { if (active) setStorage(next); }, () => {
      if (active) setError("Couldn’t check phone upload availability. Close and reopen this dialog to retry.");
    });
    return () => { active = false; };
  }, [local]);

  useEffect(() => {
    if (!grant) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const result = await getMobileUploadSession(projectId, grant.id);
        if (!active) return;
        setError("");
        if (result.state === "completed") {
          clearInterval(timer);
          onUploaded();
        } else if (result.state === "expired" || result.state === "canceled" || result.state === "failed") {
          clearInterval(timer);
          setGrant(null);
          setError(result.state === "failed" ? "Twinkle couldn’t verify this video. Generate a new code and try another clip." : "This code expired. Generate a new one to try again.");
        } else if (result.state === "processing") {
          setWaiting("Video received. Checking the file…");
        } else if (result.state === "claimed") {
          setWaiting("Phone connected. Waiting for the upload…");
        }
      } catch {
        if (active) setError("Can’t check the upload yet. Twinkle will retry.");
      }
    }, 2500);
    return () => { active = false; clearInterval(timer); };
  }, [grant, onUploaded, projectId]);

  async function start() {
    if (!storage?.uploads && (!publicOnly || !consent)) return;
    setBusy(true);
    setError("");
    try {
      setWaiting("Waiting for your phone…");
      setGrant(await createMobileUploadSession(projectId, !!publicOnly));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t start phone upload.");
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    if (busy) return;
    if (grant) {
      setBusy(true);
      try {
        await cancelMobileUploadSession(projectId, grant.id);
      } catch {
        setError("Couldn’t close the pairing. Try again or let the code expire.");
        setBusy(false);
        return;
      }
    }
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) void close(); }}>
      <DialogContent className="text-center">
        <DialogTitle>Upload from your phone</DialogTitle>
        <DialogDescription>Scan with your phone’s camera to send one video. No app needed.</DialogDescription>
        {local && <p className="text-sm text-muted-foreground">This address works on this device only. Use Twinkle’s hosted site to scan from a phone.</p>}
        {!local && !storage && !error && <p role="status" className="text-sm">Checking upload availability…</p>}
        {storage && !storage.uploads && !storage.publicUploads && <p className="text-sm">Phone upload is unavailable. You can still add a file from this device.</p>}
        {publicOnly && !grant && <label className="flex items-start gap-2 text-left text-sm">
          <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-1" />
          I agree that anyone with the link can access the uploaded video. Twinkle deletes it after {storage.retentionDays} days.
        </label>}
        {grant ? <>
          <QRCodeSVG value={url} size={192} marginSize={4} bgColor={globalColors.surface} fgColor={globalColors.ink} title="Phone upload QR code" className="mx-auto" />
          <p role="status" className="text-sm">{waiting}</p>
          <a href={url} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4">Open upload link</a>
        </> : (storage?.uploads || publicOnly) && <Button disabled={busy || (publicOnly && !consent)} onClick={() => void start()}>{busy ? "Starting…" : publicOnly ? "Show public upload QR code" : "Show QR code"}</Button>}
        {error && <p role="alert" className="text-sm">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
