"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { genUploader } from "uploadthing/client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { auth } from "@/features/account/firebase";
import type { MediaRouter } from "@/features/media/upload-router";
import {
  cancelMediaJob,
  cancelMobileUploadSession,
  completeProjectUpload,
  createMobileUploadSession,
  deleteProjectAsset,
  estimateMedia,
  getMediaCapabilities,
  getMediaJob,
  getMediaUsage,
  getProjectUpload,
  deleteProjectUpload,
  getMobileUploadSession,
  importProjectAsset,
  listProjectAssets,
  requestAssetPlayback,
  reserveProjectUpload,
  retryMediaJob,
  startMediaInspection,
  type MediaAsset,
  type MediaCapabilities,
  type MediaUsage,
} from "@/features/media/media-client";

const { uploadFiles } = genUploader<MediaRouter>();
type MobileGrant = { id: string; grant: string; expiresAt: number };

function dateLabel(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(timestamp);
}
function formatBytes(value: number) {
  if (value < 1024 * 1024) return `${Math.ceil(value / 1024)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export function ProjectMedia({ projectId }: { projectId: string }) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [capabilities, setCapabilities] = useState<MediaCapabilities | null>(null);
  const [usage, setUsage] = useState<MediaUsage | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [visibility, setVisibility] = useState<"private" | "public">("private");
  const [importUrl, setImportUrl] = useState("");
  const [importName, setImportName] = useState("");
  const [importSize, setImportSize] = useState("");
  const [importType, setImportType] = useState("video/mp4");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [mobileGrant, setMobileGrant] = useState<MobileGrant | null>(null);
  const [mobileStatus, setMobileStatus] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [assetResult, nextUsage, nextCapabilities] = await Promise.all([
        listProjectAssets(projectId),
        getMediaUsage(),
        getMediaCapabilities(),
      ]);
      setAssets(assetResult.assets);
      setUsage(nextUsage);
      setCapabilities(nextCapabilities);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Cloud media could not be loaded.");
    }
  }, [projectId]);

  useEffect(() => { const start = setTimeout(() => void refresh(), 0); return () => clearTimeout(start); }, [refresh]);
  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    const active = assets.some((asset) => ["reserved", "processing"].includes(asset.state));
    if (active) timer.current = setInterval(() => void refresh(), 5000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [assets, refresh]);

  useEffect(() => {
    let active = true;
    if (selectedFile) {
      void estimateMedia(selectedFile.size).then((estimate) => { if (active) setEstimatedBytes(estimate.bytes); })
        .catch(() => { if (active) setEstimatedBytes(selectedFile.size); });
    }
    return () => { active = false; };
  }, [selectedFile]);

  useEffect(() => {
    if (!mobileGrant) return;
    let active = true;
    const poll = async () => {
      try {
        const result = await getMobileUploadSession(projectId, mobileGrant.id);
        if (!active) return;
        setMobileStatus(result.state);
        if (result.state === "completed") void refresh();
        if (["completed", "expired", "canceled"].includes(result.state)) {
          setMobileGrant(null);
          return;
        }
      } catch { if (active) setMobileStatus("Unable to check pairing status."); }
    };
    void poll();
    const id = setInterval(() => void poll(), 4000);
    return () => { active = false; clearInterval(id); };
  }, [mobileGrant, projectId, refresh]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setStatus("");
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The request could not be completed."); }
    finally { setBusy(false); }
  }

  async function upload() {
    if (!selectedFile || !capabilities) return;
    await run(async () => {
      if (visibility === "private" && !capabilities.uploads) throw Error("Private cloud storage is unavailable. Your file stays on this device.");
      if (visibility === "public" && !capabilities.publicUploads) throw Error("Public cloud storage is unavailable. Your file stays on this device.");
      const user = auth().currentUser;
      if (!user) throw Error("Sign in to upload.");
      const token = await user.getIdToken();
      const reservation = await reserveProjectUpload(projectId, selectedFile, visibility);
      setAssets((current) => [reservation.upload, ...current.filter((item) => item.id !== reservation.upload.id)]);
      await uploadFiles(reservation.endpoint, {
        files: [selectedFile],
        input: { projectId, uploadId: reservation.upload.id },
        headers: { Authorization: `Bearer ${token}` },
      });
      await completeProjectUpload(projectId, reservation.upload.id);
      setSelectedFile(null);
      setStatus("Upload received. Twinkle is checking the file before playback.");
      await refresh();
    });
  }

  async function play(asset: MediaAsset) {
    await run(async () => {
      const link = await requestAssetPlayback(projectId, asset.id);
      window.open(link.url, "_blank", "noopener,noreferrer");
    });
  }

  async function remove(asset: MediaAsset) {
    await run(async () => {
      await deleteProjectAsset(projectId, asset.id);
      setStatus("Deletion requested. The file is no longer available for playback.");
      await refresh();
    });
  }

  async function inspect(asset: MediaAsset) {
    await run(async () => {
      const jobId = asset.jobId ?? (await startMediaInspection(projectId, asset.id)).jobId;
      await getMediaJob(projectId, jobId);
      await refresh();
    });
  }

  async function importSource() {
    await run(async () => {
      if (!rightsConfirmed) throw Error("Confirm that you have permission to import this file.");
      const size = Number(importSize);
      await importProjectAsset(projectId, {
        url: importUrl,
        rightsConfirmed: true,
        file: { name: importName, size, type: importType, purpose: "source" },
      });
      setImportUrl("");
      setImportName("");
      setImportSize("");
      setRightsConfirmed(false);
      setStatus("Import started. The file will be checked before it is available.");
      await refresh();
    });
  }

  async function pairPhone() {
    await run(async () => {
      setMobileGrant(await createMobileUploadSession(projectId));
      setMobileStatus("waiting");
    });
  }

  async function cancelPairing() {
    if (!mobileGrant) return;
    await run(async () => {
      await cancelMobileUploadSession(projectId, mobileGrant.id);
      setMobileGrant(null);
      setMobileStatus("canceled");
    });
  }

  if (!capabilities && !error) return <p className="py-3 text-sm" role="status">Loading storage options…</p>;

  return (
    <div className="grid gap-5 border-t pt-5">
      <div>
        <h3 className="font-semibold">Cloud media</h3>
        <p className="mt-1 text-sm text-muted-foreground">Upload only after choosing storage. Source files expire seven days after registration.</p>
        {usage && <div className="mt-3">
          <div className="flex justify-between text-xs"><span>Storage used</span><span>{formatBytes(usage.usedBytes)} / {formatBytes(usage.maxBytes)}</span></div>
          <progress className="mt-1 h-2 w-full accent-primary" value={usage.usedBytes} max={usage.maxBytes} aria-label="Cloud storage used" />
        </div>}
      </div>
      {error && <p role="alert" className="border border-primary bg-secondary p-3 text-sm">{error}</p>}
      {status && <p role="status" className="text-sm">{status}</p>}
      {selectedFile && <div className="grid gap-2 border bg-background p-3 text-sm">
        <p>{selectedFile.name} · {formatBytes(selectedFile.size)}{estimatedBytes !== null ? ` · estimate ${formatBytes(estimatedBytes)}` : ""}</p>
        <label className="flex items-center gap-2"><input type="radio" checked={visibility === "private"} onChange={() => setVisibility("private")} />Keep private</label>
        {capabilities?.publicUploads && <label className="flex items-center gap-2"><input type="radio" checked={visibility === "public"} onChange={() => setVisibility("public")} />Allow public access for seven days</label>}
        {visibility === "public" && <p>Anyone with the link can save a copy. Public links may keep working briefly after deletion.</p>}
        <Button disabled={busy || estimatedBytes !== null && usage !== null && usage.usedBytes + estimatedBytes > usage.maxBytes} onClick={() => void upload()}>{busy ? "Uploading…" : visibility === "public" ? "Upload publicly" : "Upload privately"}</Button>
      </div>}
      <label className="grid gap-2 text-sm font-semibold">Choose video to upload
        <Input type="file" accept="video/mp4,video/quicktime,video/webm,audio/mpeg,audio/wav" onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} />
      </label>
      {!capabilities?.uploads && !capabilities?.publicUploads && <p className="text-xs text-muted-foreground">Cloud upload is not configured. Your media remains on this device.</p>}
      <details className="border-t pt-3">
        <summary className="cursor-pointer text-sm font-semibold">Import a source link</summary>
        <div className="mt-3 grid gap-2">
          <Input aria-label="Source HTTPS URL" value={importUrl} onChange={(e) => setImportUrl(e.target.value)} placeholder="https://approved-host.example/video.mp4" />
          <Input aria-label="Imported file name" value={importName} onChange={(e) => setImportName(e.target.value)} placeholder="clip.mp4" />
          <div className="grid gap-2 sm:grid-cols-2"><Input aria-label="Imported file size in bytes" type="number" min="1" max={32 * 1024 * 1024} value={importSize} onChange={(e) => setImportSize(e.target.value)} placeholder="Size in bytes" /><Input aria-label="Imported media type" value={importType} onChange={(e) => setImportType(e.target.value)} /></div>
          <label className="flex gap-2 text-xs"><input type="checkbox" checked={rightsConfirmed} onChange={(e) => setRightsConfirmed(e.target.checked)} />I own this media or have permission to import and edit it.</label>
          <Button variant="outline" disabled={busy || !importUrl || !importName || !importSize || !rightsConfirmed} onClick={() => void importSource()}>Import source</Button>
          {!importUrl && <p className="text-xs text-muted-foreground">Imports are accepted only from configured approved HTTPS hosts.</p>}
        </div>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={busy} onClick={() => void pairPhone()}>Upload from phone</Button>
        {mobileGrant && <div className="w-full border bg-background p-3 text-sm">
          <p>Pairing expires {dateLabel(mobileGrant.expiresAt)} · Status: {mobileStatus}</p>
          <label className="mt-2 grid gap-1">One-time upload grant
            <textarea readOnly className="w-full border bg-card p-2 font-mono text-xs" value={mobileGrant.grant} />
          </label>
          <Button className="mt-2" variant="outline" onClick={() => void cancelPairing()}>Cancel pairing</Button>
          <p className="mt-2 text-xs text-muted-foreground">Keep this one-time grant private. It allows one upload to this project until it expires.</p>
        </div>}
      </div>
      <div className="grid gap-3">
        <h4 className="text-sm font-semibold">Files · {assets.length}</h4>
        {assets.length === 0 && <p className="text-sm text-muted-foreground">No cloud files in this project.</p>}
        {assets.map((asset) => <article key={asset.id} className="grid gap-2 border bg-background p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{asset.name}</p>
            <p className="text-xs text-muted-foreground">{formatBytes(asset.size)} · {asset.state} · {asset.state === "expired" ? "Expired" : `Expires ${dateLabel(asset.expiresAt)}`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {asset.state === "ready" && <Button variant="outline" onClick={() => void play(asset)}>Open / download</Button>}{asset.state === "reserved" && <><Button variant="outline" onClick={() => void run(async () => { await getProjectUpload(projectId, asset.id); await refresh(); })}>Check upload</Button><Button variant="ghost" onClick={() => void run(async () => { await deleteProjectUpload(projectId, asset.id); await refresh(); })}>Cancel reservation</Button></>}
            {asset.state === "processing" && asset.jobId && <><Button variant="outline" onClick={() => void inspect(asset)}>Check processing</Button><Button variant="outline" onClick={() => void run(async () => { await cancelMediaJob(projectId, asset.jobId!); await refresh(); })}>Cancel check</Button></>}
            {asset.state === "failed" && asset.jobId && <Button variant="outline" onClick={() => void run(async () => { await retryMediaJob(projectId, asset.jobId!); await refresh(); })}>Retry check</Button>}
            {asset.state !== "expired" && asset.state !== "deleting" && <Button variant="ghost" aria-label={`Delete ${asset.name}`} onClick={() => void remove(asset)}>Delete</Button>}
          </div>
        </article>)}
      </div>
    </div>
  );
}
