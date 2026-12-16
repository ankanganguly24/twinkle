"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MediaAsset } from "@/features/media/media-client";
import {
  EditorRequestError,
  deleteCaptions,
  downloadEditorOutput,
  patchCaptions,
  getCaptions,
  getEdit,
  getEditorCatalog,
  getEditorJob,
  getRevisions,
  getRevision,
  getTranscript,
  importCaptions,
  listEditorJobs,
  patchEdit,
  replaceEdit,
  requestEditorJob,
  restoreRevision,
  saveCaptions,
  saveThumbnail,
  updateMix,
  type EditorRevision,
  type SavedEdit,
} from "@/features/editor/editor-client";

const captionCue = z.object({ id: z.string(), text: z.string(), startMs: z.number(), endMs: z.number() });
const captionTrack = z.object({ language: z.string(), cues: z.array(captionCue.passthrough()), style: z.record(z.string(), z.unknown()).optional() });
const timelineClips = z.array(z.object({ id: z.string(), assetId: z.string(), startMs: z.number(), endMs: z.number() }));
export type CaptionCue = z.infer<typeof captionCue>;
type Track = { id?: string; language?: string; cues?: unknown[] };
type Job = { id: string; state: string; format?: string | null; revisionId?: string; createdAt?: number };

export function EditorWorkspace({ projectId, assets, tool, onCues, captionStyle }: { projectId: string; assets: MediaAsset[]; tool: string; onCues: (cues: CaptionCue[]) => void; captionStyle: "clean" | "punchy" | "paper" }) {
  const [edit, setEdit] = useState<SavedEdit | null>(null);
  const [revisions, setRevisions] = useState<EditorRevision[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [captions, setCaptions] = useState<Track[]>([]);
  const [catalog, setCatalog] = useState<string[]>([]);
  const [subtitleFile, setSubtitleFile] = useState<File | null>(null);
  const jobAbort = useRef<AbortController | null>(null);
  useEffect(() => () => jobAbort.current?.abort(), []);
  const [voiceLevel, setVoiceLevel] = useState(1);
  const [musicLevel, setMusicLevel] = useState(0.2);
  const [revisionDetails, setRevisionDetails] = useState("");
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [nextEdit, history, exportList, trackList, available] = await Promise.all([
      getEdit(projectId), getRevisions(projectId), listEditorJobs(projectId), getCaptions(projectId),
      getEditorCatalog(),
    ]);
    setEdit(nextEdit);
    setRevisions(history.revisions);
    setJobs(exportList.exports as Job[]);
    setCaptions(trackList.tracks as Track[]);
    setCatalog(available.formats);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => active ? refresh() : undefined).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Editor data could not be loaded.");
    });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    const automatic = captions.find((item) => item.id?.startsWith("auto-")) ?? captions[0];
    const parsed = z.array(captionCue).safeParse(automatic?.cues ?? []);
    onCues(parsed.success ? parsed.data : []);
  }, [captions, onCues]);

  async function waitForResult(jobId: string, signal: AbortSignal, label: string) {
    const deadline = Date.now() + 300_000;
    while (Date.now() < deadline) {
      signal.throwIfAborted();
      const job = await getEditorJob(projectId, jobId);
      signal.throwIfAborted();
      if (job.state === "succeeded") return job.result;
      if (job.state === "failed" || job.state === "canceled") throw new Error(`Couldn’t finish ${label}. Try again.`);
      await new Promise<void>((resolve) => setTimeout(resolve, 2200));
    }
    throw new Error(`${label} is still processing. Check back before trying again.`);
  }

  async function generateCaptions() {
    if (!edit) return;
    const clips = timelineClips.parse(edit.edit.clips ?? []);
    const asset = clips.length ? assets.find((item) => item.id === clips[0].assetId) : assets[0];
    if (!asset?.durationMs) throw new Error("Add a video before generating captions.");
    if (clips.length > 1 || (clips.length === 1 && (clips[0].startMs !== 0 || clips[0].endMs !== asset.durationMs))) {
      throw new Error("Automatic captions currently work on one full clip. To caption this timeline, use a subtitle file.");
    }
    const controller = new AbortController();
    jobAbort.current = controller;
    const revision = clips.length ? edit : await patchEdit(projectId, edit.etag, {
      operations: [{ op: "add", clip: { id: crypto.randomUUID(), assetId: asset.id, startMs: 0, endMs: asset.durationMs } }],
    });
    setEdit(revision);
    setMessage("Listening to your video…");
    try {
      await getTranscript(projectId, asset.id);
    } catch (reason) {
      if (!(reason instanceof EditorRequestError) || ![404, 410].includes(reason.status)) throw reason;
      const job = await requestEditorJob(projectId, "processing-jobs", { operation: "transcribe", assetId: asset.id });
      await waitForResult(job.jobId, controller.signal, "speech recognition");
    }
    setMessage("Creating timed subtitles…");
    const style = captionStyle === "punchy" ? { font: "Manrope", size: 52, bold: true } :
      captionStyle === "paper" ? { font: "Manrope", size: 40, bold: true } : { font: "Inter", size: 40 };
    const job = await requestEditorJob(projectId, "processing-jobs", {
      operation: "generate_captions", assetId: asset.id, options: { style },
    });
    const result = z.object({ track: captionTrack }).safeParse(await waitForResult(job.jobId, controller.signal, "captions"));
    if (!result.success || !result.data.track.cues.length) throw new Error("No speech was found in this clip.");
    await saveCaptions(projectId, "auto-" + asset.id, revision.etag, result.data.track);
    await refresh();
  }

  async function generateThumbnail() {
    if (!edit) return;
    const clips = timelineClips.parse(edit.edit.clips ?? []);
    const asset = assets[0];
    if (!clips.length && !asset?.durationMs) throw new Error("Add a video before generating a thumbnail.");
    const revision = clips.length ? edit : await patchEdit(projectId, edit.etag, {
      operations: [{ op: "add", clip: { id: crypto.randomUUID(), assetId: asset.id, startMs: 0, endMs: asset.durationMs } }],
    });
    const updated = await saveThumbnail(projectId, revision.etag, { frameMs: 0 });
    setEdit({ ...updated, etag: `"${updated.version}"` });
    const controller = new AbortController();
    jobAbort.current = controller;
    setMessage("Creating a thumbnail from the opening frame…");
    const job = await requestEditorJob(projectId, "exports", { revisionId: updated.revisionId, format: "thumbnail", resolution: "720p" });
    await waitForResult(job.jobId, controller.signal, "thumbnail");
    await refresh();
  }

  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); if (success) setMessage(success); }
    catch (reason) {
      setMessage("");
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof EditorRequestError && reason.status === 503
        ? "This editor service is unavailable right now. Try again later."
        : reason instanceof Error ? reason.message : "The editor request failed.");
    }
    finally { setBusy(false); }
  }
  async function updateEdit(operations: unknown) {
    if (!edit) return;
    const next = await patchEdit(projectId, edit.etag, { operations });
    setEdit(next);
    const [history, trackList] = await Promise.all([getRevisions(projectId), getCaptions(projectId)]);
    setRevisions(history.revisions); setCaptions(trackList.tracks as Track[]);
  }
  async function addAsset(asset: MediaAsset) {
    if (!edit || !asset.durationMs) throw new Error("This media has no inspected duration yet.");
    await updateEdit([{ op: "add", clip: { id: crypto.randomUUID(), assetId: asset.id, startMs: 0, endMs: asset.durationMs } }]);
  }
  async function queueJob(endpoint: "previews" | "exports", format: string) {
    if (!edit?.revisionId) throw new Error("Add a ready media clip and save an edit revision first.");
    await requestEditorJob(projectId, endpoint, { revisionId: edit.revisionId, format, resolution: "720p", fps: 30, preset: "standard" });
    setJobs((await listEditorJobs(projectId)).exports as Job[]);
  }
  async function refreshJob(jobId: string) {
    await run(async () => {
      const job = await getEditorJob(projectId, jobId);
      setJobs((current) => current.map((item) => item.id === jobId ? { ...item, ...job } as Job : item));
    });
  }

  if (!edit && !error) return <p role="status" className="py-4 text-sm">Loading editor tools…</p>;
  return <section className="grid gap-4" aria-labelledby="workspace-title">
    <h2 id="workspace-title" className="sr-only">Editing tools</h2>
    {error && <p role="alert" className="border border-primary bg-secondary p-3 text-sm">{error}</p>}
    {message && <p role="status" className="border bg-card p-3 text-sm">{message}</p>}
    {edit && <>
      <div hidden={tool !== "cut"} className="grid gap-4 [&[hidden]]:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Timeline · {(edit.edit.clips as unknown[]).length} clips</h3><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || !edit.revisionId || !assets.some((asset) => asset.state === "ready" && asset.type.startsWith("video/"))} onClick={() => void run(async () => { const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/")); if (!asset) return; await requestEditorJob(projectId, "processing-jobs", { operation: "suggest_cuts", assetId: asset.id, revisionId: edit.revisionId }); setJobs((await listEditorJobs(projectId)).exports as Job[]); }, "Cut suggestions queued. Transcribe this source first.")}>Suggest cuts</Button></div><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { setEdit(await replaceEdit(projectId, edit.etag, edit.edit)); await refresh(); }, "Complete draft saved.")}>Save full draft</Button></div><label className="flex items-center gap-2 text-sm">Frame <select className="min-h-10 border bg-background px-2" value={String((edit.edit.framing as { ratio?: string } | undefined)?.ratio ?? "9:16")} onChange={(event) => void run(() => updateEdit([{ op: "frame", framing: { ratio: event.target.value, mode: "fit", safeArea: true } }]), "Frame updated.")}><option>9:16</option><option>4:5</option><option>1:1</option><option>16:9</option></select></label></div>
        {assets.filter((asset) => asset.state === "ready" && asset.type.startsWith("video/")).length === 0 && <p className="text-sm text-muted-foreground">Add a ready video from Media to start your timeline.</p>}
        {assets.filter((asset) => asset.state === "ready" && asset.type.startsWith("video/")).map((asset) => <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" key={asset.id}><span className="text-sm">{asset.name} · {Math.round((asset.durationMs ?? 0) / 1000)} sec</span><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => addAsset(asset), "Clip added to timeline.")}>Add clip</Button></div>)}
        {(edit.edit.clips as { id: string; assetId: string; startMs: number; endMs: number }[]).map((clip, index) => <div key={clip.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><span className="text-sm">{index + 1}. {assets.find((asset) => asset.id === clip.assetId)?.name ?? clip.assetId} · {Math.round((clip.endMs - clip.startMs) / 1000)} sec</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => updateEdit([{ op: "remove", id: clip.id }]), "Clip removed.")}>Remove</Button></div>)}
      </div>
      <div hidden={tool !== "cut"} className="grid gap-4 [&[hidden]]:hidden"><h3 className="font-semibold">Revisions</h3>{revisions.slice(0, 8).map((revision) => <div key={revision.id} className="flex items-center justify-between gap-3 border-t pt-2 text-sm"><span>Version {revision.version} · {new Date(revision.createdAt).toLocaleString()}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { const snapshot = await getRevision(projectId, revision.id); setRevisionDetails(`Version ${snapshot.version} · ${snapshot.revisionId ?? revision.id}`); }, "Revision loaded.")}>Inspect</Button><Button size="sm" variant="outline" disabled={busy || revision.id === edit.revisionId} onClick={() => void run(async () => { await restoreRevision(projectId, revision.id, edit.etag); await refresh(); }, "Revision restored.")}>Restore</Button></div></div>)}{revisionDetails && <p role="status" className="text-xs text-muted-foreground">{revisionDetails}</p>}{!revisions.length && <p className="text-sm text-muted-foreground">Your edit history will appear here.</p>}</div>
      <div hidden={tool !== "captions"} className="space-y-4 border-t pt-4">
        <Button disabled={busy} onClick={() => void run(generateCaptions, "Captions are ready.")}>Generate captions</Button>
        <p className="text-sm text-muted-foreground">Turn the speech in your video into timed subtitles.</p>
        <details className="border-t pt-3">
          <summary className="cursor-pointer text-sm font-semibold">I already have subtitles</summary>
          <div className="mt-3 grid gap-3">
            <label className="grid gap-1 text-sm">Choose a subtitle file
              <Input type="file" accept=".srt,.vtt" onChange={(event) => setSubtitleFile(event.target.files?.[0] ?? null)} />
            </label>
            <p className="text-xs text-muted-foreground">Accepts .srt and .vtt files.</p>
            <Button className="justify-self-start" variant="outline" disabled={busy || !subtitleFile} onClick={() => {
              if (!subtitleFile) return;
              void run(async () => {
                if (subtitleFile.size > 250_000) throw new Error("Choose a subtitle file smaller than 250 KB.");
                const parsed = await importCaptions(projectId, await subtitleFile.text(), "English");
                if (parsed.issues.length) throw new Error("Some subtitle times are invalid. Check the file and try again.");
                await saveCaptions(projectId, crypto.randomUUID(), edit.etag, parsed.track);
                setSubtitleFile(null);
                await refresh();
              }, "Subtitles added.");
            }}>Add subtitles</Button>
          </div>
        </details>
        {captions.map((track) => { const cue = track.cues?.[0] as { id?: string; text?: string } | undefined; return <div key={track.id} className="grid gap-2 border-t pt-2 text-sm"><div className="flex items-center justify-between"><span>{track.language} · {track.cues?.length ?? 0} cues</span><Button size="sm" variant="ghost" disabled={busy || !edit} onClick={() => void run(async () => { if (edit && track.id) await deleteCaptions(projectId, track.id, edit.etag); await refresh(); }, "Caption track deleted.")}>Delete track</Button></div>{cue?.id && <div className="flex gap-2"><Input aria-label="Edit first caption cue" value={captionDrafts[track.id ?? ""] ?? cue.text ?? ""} onChange={(event) => setCaptionDrafts((current) => ({ ...current, [track.id ?? ""]: event.target.value }))} /><Button size="sm" variant="outline" disabled={busy || !edit} onClick={() => void run(async () => { if (edit && track.id && cue.id) await patchCaptions(projectId, track.id, edit.etag, { operations: [{ op: "update", id: cue.id, changes: { text: captionDrafts[track.id] ?? cue.text } }] }); await refresh(); }, "Caption cue updated.")}>Save cue</Button></div>}</div>; })}</div>
      <div hidden={tool !== "sound"} className="grid gap-4 [&[hidden]]:hidden"><h3 className="font-semibold">Sound</h3><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || !edit.revisionId || !assets.some((asset) => asset.state === "ready" && asset.type.startsWith("video/"))} onClick={() => void run(async () => { const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/")); if (!asset) return; await requestEditorJob(projectId, "processing-jobs", { operation: "clean_audio", assetId: asset.id, revisionId: edit.revisionId, options: { noiseReduction: 0.5, normalize: true } }); setJobs((await listEditorJobs(projectId)).exports as Job[]); }, "Audio cleanup queued.")}>Clean audio</Button></div><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">Voice level<input type="range" min="0" max="1" step="0.05" value={voiceLevel} onChange={(event) => setVoiceLevel(Number(event.target.value))} /></label><label className="grid gap-1 text-sm">Music level<input type="range" min="0" max="1" step="0.05" value={musicLevel} onChange={(event) => setMusicLevel(Number(event.target.value))} /></label></div><Button variant="outline" className="justify-self-start" disabled={busy} onClick={() => void run(async () => { await updateMix(projectId, edit.etag, { voice: voiceLevel, music: musicLevel }); await refresh(); }, "Sound settings saved.")}>Save sound settings</Button></div>
      <div hidden={tool !== "export"} className="grid gap-4 [&[hidden]]:hidden"><h3 className="font-semibold">Preview and export</h3><p className="text-sm text-muted-foreground">Add a clip to the timeline before exporting. Check back here for downloads.</p><div className="flex flex-wrap gap-2"><Button disabled={busy || !edit.revisionId} onClick={() => void run(() => queueJob("previews", "mp4"), "Preview queued.")}>Create preview</Button><Button variant="outline" disabled={busy || !edit.revisionId} onClick={() => void run(() => queueJob("exports", "mp4"), "Export queued.")}>Export MP4</Button><Button variant="outline" disabled={busy || !edit.revisionId || !catalog.includes("srt")} onClick={() => void run(() => queueJob("exports", "srt"), "Subtitle export queued.")}>Export SRT</Button><Button variant="outline" disabled={busy} onClick={() => void run(generateThumbnail, "Thumbnail ready to download.")}>Generate a thumbnail</Button></div>{jobs.map((job) => <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm"><span>{job.format ?? "Media"} · {job.state}</span><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void refreshJob(job.id)}>Refresh status</Button>{job.state === "succeeded" && job.format && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => downloadEditorOutput(projectId, job.id))}>Download</Button>}</div></div>)}</div>
    </>}
  </section>;
}
