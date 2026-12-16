"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { genUploader } from "uploadthing/client";

import { Button } from "@/components/ui/button";
import { MAX_IMPORT_BYTES, normalizeSourceFile, validateAudioFile, validateSourceFile, videoTypes, audioTypes } from "@/features/media/media-input";
import { Input } from "@/components/ui/input";
import { PhoneUploadDialog } from "./phone-upload-dialog";
import { auth } from "@/features/account/firebase";
import type { MediaRouter } from "@/features/media/upload-router";
import {
  cancelMediaJob,
  completeProjectUpload,
  deleteProjectAsset,
  getMediaCapabilities,
  getMediaJob,
  getMediaUsage,
  getProjectUpload,
  deleteProjectUpload,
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

function dateLabel(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(timestamp);
}
function formatBytes(value: number) {
  if (value < 1024 * 1024) return `${Math.ceil(value / 1024)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export function ProjectMedia({ projectId, compact = false }: { projectId: string; compact?: boolean }) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  return <ProjectMediaPanel projectId={projectId} assets={assets} setAssets={setAssets} compact={compact} />;
}

export function ProjectMediaPanel({ projectId, assets, setAssets, suggestedFile, compact = false }: {
  projectId: string;
  assets: MediaAsset[];
  suggestedFile?: File;
  compact?: boolean;
  setAssets: Dispatch<SetStateAction<MediaAsset[]>>;
}) {
  const [capabilities, setCapabilities] = useState<MediaCapabilities | null>(null);
  const [usage, setUsage] = useState<MediaUsage | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPurpose, setSelectedPurpose] = useState<"source" | "audio">("source");
  const [audioRightsConfirmed, setAudioRightsConfirmed] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public" | null>(null);
  const [importUrl, setImportUrl] = useState("");
  const [importName, setImportName] = useState("");
  const [importSize, setImportSize] = useState("");
  const [importType, setImportType] = useState("video/mp4");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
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
      setLoadError("");
    } catch (reason) {
      setLoadError(reason instanceof Error ? reason.message : "Cloud media could not be loaded.");
    }
  }, [projectId, setAssets]);

  useEffect(() => { const start = setTimeout(() => void refresh(), 0); return () => clearTimeout(start); }, [refresh]);
  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    const active = assets.some((asset) => ["reserved", "importing", "processing", "deleting"].includes(asset.state));
    if (active) timer.current = setInterval(() => void refresh(), 5000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [assets, refresh]);

  const canUpload = !!(capabilities?.uploads || capabilities?.publicUploads);
  const fileError = selectedFile ? (selectedPurpose === "audio" ? validateAudioFile(selectedFile, capabilities?.maxFileBytes) : validateSourceFile(selectedFile, capabilities?.maxFileBytes)) : null;
  const overQuota = !!(selectedFile && usage && usage.usedBytes + selectedFile.size > usage.maxBytes);
  const storageChoice = visibility === "public" && capabilities?.publicUploads ? "public"
    : capabilities?.uploads ? "private" : null;

  function pickFile(file: File | null, purpose: "source" | "audio" = "source") {
    setSelectedFile(file ? normalizeSourceFile(file) : null);
    setSelectedPurpose(purpose);
    setAudioRightsConfirmed(false);
    setVisibility(null);
    setError("");
    setStatus("");
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setStatus("");
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The request could not be completed."); }
    finally { setBusy(false); }
  }

  async function upload() {
    if (!selectedFile || !storageChoice || fileError || overQuota || busy || (selectedPurpose === "audio" && !audioRightsConfirmed)) return;
    await run(async () => {
      const user = auth().currentUser;
      if (!user) throw Error("Sign in to upload.");
      const token = await user.getIdToken();
      const reservation = await reserveProjectUpload(projectId, selectedFile, storageChoice, selectedPurpose);
      setAssets((current) => [reservation.upload, ...current.filter((item) => item.id !== reservation.upload.id)]);
      await uploadFiles(reservation.endpoint, {
        files: [selectedFile],
        input: { projectId, uploadId: reservation.upload.id },
        headers: { Authorization: `Bearer ${token}` },
      });
      await completeProjectUpload(projectId, reservation.upload.id);
      pickFile(null);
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
      const { jobId } = await startMediaInspection(projectId, asset.id);
      const job = await getMediaJob(projectId, jobId);
    setStatus(job.state === "queued" || job.state === "running" ? "Checking the uploaded file. This list will update when it’s ready." : "File status refreshed.");
      await refresh();
    });
  }

  async function importSource() {
    if (!capabilities?.uploads || busy || !rightsConfirmed) return;
    const url = URL.canParse(importUrl.trim()) ? new URL(importUrl.trim()) : null;
    if (!url || url.protocol !== "https:" || url.username || url.password || url.port || url.href.length > 2048) {
      setError("Enter an HTTPS link to a video on an approved host.");
      return;
    }
    const file = { name: importName.trim(), size: Number(importSize), type: importType, purpose: "source" as const };
    const issue = validateSourceFile(file, MAX_IMPORT_BYTES);
    if (issue) {
      setError(issue);
      return;
    }
    await run(async () => {
      await importProjectAsset(projectId, { url: url.href, rightsConfirmed: true, file });
      setImportUrl("");
      setImportName("");
      setImportSize("");
      setRightsConfirmed(false);
      setStatus("Import started. The file will be checked before it is available.");
      await refresh();
    });
  }

  const handlePhoneUpload = useCallback(() => {
    setPhoneOpen(false);
    void refresh();
  }, [refresh]);

  if (!capabilities && !loadError) return <p className="py-3 text-sm" role="status">Loading storage options…</p>;

  const storage = usage && <div>
    <div className="flex justify-between gap-2 text-xs"><span>Storage used</span><span>{formatBytes(usage.usedBytes)} / {formatBytes(usage.maxBytes)}</span></div>
    <progress className="mt-1 h-2 w-full accent-primary" value={usage.usedBytes} max={usage.maxBytes} aria-label="Cloud storage used" />
  </div>;
  const files = (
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
            {asset.state === "failed" && asset.jobId && <Button variant="outline" onClick={() => void run(async () => { await retryMediaJob(projectId, asset.jobId!); await inspect({ ...asset, state: "processing" }); })}>Retry check</Button>}
            {asset.state !== "expired" && asset.state !== "deleting" && <Button variant="ghost" aria-label={`Delete ${asset.name}`} onClick={() => void remove(asset)}>Delete</Button>}
          </div>
        </article>)}
      </div>
  );
  const uploads = <div className="grid min-w-0 gap-4">
    {!capabilities?.uploads && capabilities && <p className="text-sm text-muted-foreground">
      {capabilities.publicUploads
        ? "Private upload is unavailable in this environment. You can keep previewing locally or explicitly choose a public link."
        : "Cloud uploads are unavailable in this environment. You can still preview footage locally."}
    </p>}
    {canUpload && <>
      <label className="grid min-w-0 gap-2 text-sm font-semibold">Choose a video for cloud upload
        <Input type="file" className="h-auto min-h-11 bg-background py-2" accept={videoTypes.join(",")}
          disabled={busy} onChange={(event) => {
            pickFile(event.currentTarget.files?.[0] ?? null);
            event.currentTarget.value = "";
          }} />
      </label>
      <p className="text-xs text-muted-foreground">MP4, MOV or WebM · up to {formatBytes(capabilities?.maxFileBytes ?? 0)}.</p>
      <label className="grid min-w-0 gap-2 text-sm font-semibold">Add music or sound effects
        <Input type="file" className="h-auto min-h-11 bg-background py-2" accept={audioTypes.join(",")}
          disabled={busy} onChange={(event) => {
            pickFile(event.currentTarget.files?.[0] ?? null, "audio");
            event.currentTarget.value = "";
          }} />
      </label>
      <p className="text-xs text-muted-foreground">MP3 or WAV. Upload audio you have permission to use; files follow the same visibility choice and seven-day cleanup.</p>
      {suggestedFile && !selectedFile && <Button variant="outline" className="justify-self-start whitespace-normal" onClick={() => pickFile(suggestedFile)}>Use the local preview clip</Button>}
    </>}
    {selectedFile && canUpload && <fieldset disabled={busy} className="grid min-w-0 gap-3 border bg-background p-3 text-sm">
      <legend className="px-1 font-semibold">Upload settings</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 break-words">{selectedFile.name} · {formatBytes(selectedFile.size)}</p>
        <Button size="sm" variant="ghost" onClick={() => pickFile(null)}>Clear selection</Button>
      </div>
      {fileError && <p role="alert">{fileError}</p>}
      {overQuota && <p role="alert">This file exceeds your remaining cloud storage.</p>}
      {!fileError && !overQuota && <>
        {selectedPurpose === "audio" && <label className="flex items-start gap-2"><input type="checkbox" checked={audioRightsConfirmed} onChange={(event) => setAudioRightsConfirmed(event.currentTarget.checked)} />I have the rights to use this audio in my video.</label>}
        {capabilities?.uploads && <label className="flex items-start gap-2"><input type="radio" checked={storageChoice === "private"} onChange={() => setVisibility("private")} />Keep private</label>}
        {capabilities?.publicUploads && <label className="flex items-start gap-2"><input type="radio" checked={storageChoice === "public"} onChange={() => setVisibility("public")} />Allow anyone with the link to view or download this file for seven days</label>}
        {storageChoice === "public" && <p className="text-muted-foreground">A public link may keep working briefly after deletion. Use it only for footage you’re comfortable sharing.</p>}
        <Button className="justify-self-start" disabled={!storageChoice || busy || (selectedPurpose === "audio" && !audioRightsConfirmed)} onClick={() => void upload()}>
          {busy ? "Uploading…" : storageChoice === "public" ? "Upload publicly" : storageChoice === "private" ? "Upload privately" : "Choose upload visibility"}
        </Button>
      </>}
    </fieldset>}
    {capabilities?.uploads && <>
      <Button variant="outline" disabled={busy} className="justify-self-start" onClick={() => setPhoneOpen(true)}>Upload from phone</Button>
      {phoneOpen && <PhoneUploadDialog projectId={projectId} onClose={() => setPhoneOpen(false)} onUploaded={handlePhoneUpload} />}
      <details className="border-t pt-3">
        <summary className="cursor-pointer text-sm font-semibold">Import from a link</summary>
        <form className="mt-3 grid min-w-0 gap-3" onSubmit={(event) => { event.preventDefault(); void importSource(); }}>
          <label className="grid gap-1 text-sm">Direct video link
            <Input required type="url" className="h-11 bg-background" value={importUrl} onChange={(event) => setImportUrl(event.target.value)} placeholder="https://…" maxLength={2048} />
          </label>
          <label className="grid gap-1 text-sm">File name
            <Input required className="h-11 bg-background" value={importName} onChange={(event) => setImportName(event.target.value)} placeholder="clip.mp4" maxLength={160} />
          </label>
          <label className="grid gap-1 text-sm">File size in bytes
            <Input required className="h-11 bg-background" type="number" min={1} max={MAX_IMPORT_BYTES} step={1} value={importSize} onChange={(event) => setImportSize(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">Video format
            <select className="h-11 min-w-0 border bg-background px-3" value={importType} onChange={(event) => setImportType(event.target.value)}>
              <option value="video/mp4">MP4</option><option value="video/quicktime">MOV</option><option value="video/webm">WebM</option>
            </select>
          </label>
          <p className="text-xs text-muted-foreground">Use a direct link from an approved HTTPS host. The size must match the original file exactly, up to 32 MB.</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} />I own this video or have permission to import and edit it.</label>
          <Button type="submit" variant="outline" className="justify-self-start" disabled={busy}>Import video</Button>
        </form>
      </details>
    </>}
  </div>;

  return (
    <div className="grid gap-5 border-t pt-4">
      {!compact && <div className="grid gap-2">
        <h3 className="font-semibold">Cloud media</h3>
        <p className="text-sm text-muted-foreground">Upload only after choosing storage. Source files expire seven days after registration.</p>
        {storage}
      </div>}
      {loadError && <div className="grid justify-items-start gap-2"><p role="alert" className="text-sm">{loadError}</p><Button variant="outline" onClick={() => void refresh()}>Retry loading media</Button></div>}
      {error && <p role="alert" className="border border-primary bg-secondary p-3 text-sm">{error}</p>}
      {status && <p role="status" className="text-sm">{status}</p>}
      {compact ? <>
        {files}
        <details className="border-t pt-3">
          <summary className="cursor-pointer text-sm font-semibold">Add files</summary>
          <div className="mt-3 grid gap-4">
            {uploads}
            {storage}
          </div>
        </details>
      </> : <>{uploads}{files}</>}
    </div>
  );
}
