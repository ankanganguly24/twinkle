"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listProjectAssets, type MediaAsset } from "@/features/media/media-client";
import {
  deleteCaptions,
  patchCaptions,
  getCaptions,
  getDictionary,
  getEdit,
  getEditorCatalog,
  getEditorJob,
  getRevisions,
  getRevision,
  getStockMedia,
  getTranscript,
  importCaptions,
  listBrandKits,
  listEditorJobs,
  listLibraryAssets,
  listStyles,
  patchEdit,
  replaceEdit,
  removeBrandKit,
  removeLibraryAsset,
  removeStyle,
  registerLibraryAsset,
  requestEditorJob,
  restoreRevision,
  saveBrandKit,
  saveCaptions,
  saveStyle,
  saveThumbnail,
  updateDictionary,
  updateMix,
  type EditorRevision,
  type SavedEdit,
} from "@/features/editor/editor-client";

type Track = { id?: string; language?: string; cues?: unknown[] };
type Job = { id: string; state: string; format?: string | null; downloadUrl?: string; revisionId?: string; createdAt?: number };

export function EditorWorkspace({ projectId }: { projectId: string }) {
  const [edit, setEdit] = useState<SavedEdit | null>(null);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [revisions, setRevisions] = useState<EditorRevision[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [captions, setCaptions] = useState<Track[]>([]);
  const [catalog, setCatalog] = useState<string[]>([]);
  const [styles, setStyles] = useState<Record<string, unknown>[]>([]);
  const [kits, setKits] = useState<Record<string, unknown>[]>([]);
  const [library, setLibrary] = useState<Record<string, unknown>[]>([]);
  const [dictionaryText, setDictionaryText] = useState("");
  const [subtitleText, setSubtitleText] = useState("");
  const [stockSearch, setStockSearch] = useState("fitness");
  const [voiceLevel, setVoiceLevel] = useState(1);
  const [musicLevel, setMusicLevel] = useState(0.2);
  const [jobDetails, setJobDetails] = useState("");
  const [revisionDetails, setRevisionDetails] = useState("");
  const [transcriptDetails, setTranscriptDetails] = useState("");
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
  const [styleNames, setStyleNames] = useState<Record<string, string>>({});
  const [kitNames, setKitNames] = useState<Record<string, string>>({});
  const [libraryRights, setLibraryRights] = useState<"owned" | "licensed">("owned");
  const [libraryRightsConfirmed, setLibraryRightsConfirmed] = useState(false);
  const [stock, setStock] = useState<Record<string, unknown>[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [nextEdit, media, history, exportList, trackList, available, presetList, kitList, libraryList, dictionary] = await Promise.all([
      getEdit(projectId), listProjectAssets(projectId), getRevisions(projectId), listEditorJobs(projectId), getCaptions(projectId),
      getEditorCatalog(), listStyles(), listBrandKits(), listLibraryAssets(), getDictionary(),
    ]);
    setEdit(nextEdit);
    setAssets(media.assets);
    setRevisions(history.revisions);
    setJobs(exportList.exports as Job[]);
    setCaptions(trackList.tracks as Track[]);
    setCatalog(available.formats);
    setStyles(presetList.styles);
    setStyleNames(Object.fromEntries(presetList.styles.filter((item) => typeof item.id === "string").map((item) => [String(item.id), String(item.name ?? "")] )));
    setKits(kitList.kits);
    setKitNames(Object.fromEntries(kitList.kits.filter((item) => typeof item.id === "string").map((item) => [String(item.id), String(item.name ?? "")] )));
    setLibrary(libraryList.assets);
    setDictionaryText(JSON.stringify(dictionary.entries, null, 2));
  }, [projectId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => active ? refresh() : undefined).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Editor data could not be loaded.");
    });
    return () => { active = false; };
  }, [refresh]);

  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true); setError(""); setMessage("");
    try { await action(); if (success) setMessage(success); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The editor request failed."); }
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
      setJobDetails(JSON.stringify(job, null, 2));
    });
  }

  if (!edit && !error) return <p role="status" className="py-4 text-sm">Loading editor tools…</p>;
  return <section className="mt-8 grid gap-5 border-t pt-6" aria-labelledby="workspace-title">
    <div><p className="kicker">Saved project tools</p><h2 id="workspace-title" className="mt-2 text-2xl">Edit, review and export</h2><p className="mt-2 text-sm text-muted-foreground">Cloud editing needs a saved project and ready cloud media. Your local camera clips remain in this browser.</p></div>
    {error && <p role="alert" className="border border-primary bg-secondary p-3 text-sm">{error}</p>}
    {message && <p role="status" className="border bg-card p-3 text-sm">{message}</p>}
    {edit && <>
      <div className="grid gap-4 border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Timeline · {(edit.edit.clips as unknown[]).length} clips</h3><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { setEdit(await replaceEdit(projectId, edit.etag, edit.edit)); await refresh(); }, "Complete draft saved.")}>Save full draft</Button></div><label className="flex items-center gap-2 text-sm">Frame <select className="min-h-10 border bg-background px-2" value={String((edit.edit.framing as { ratio?: string } | undefined)?.ratio ?? "9:16")} onChange={(event) => void run(() => updateEdit([{ op: "frame", framing: { ratio: event.target.value, mode: "fit", safeArea: true } }]), "Frame updated.")}><option>9:16</option><option>4:5</option><option>1:1</option><option>16:9</option></select></label></div>
        {assets.filter((asset) => asset.state === "ready" && asset.type.startsWith("video/")).length === 0 && <p className="text-sm text-muted-foreground">Upload and inspect a video in Project files above to add it to the timeline.</p>}
        {assets.filter((asset) => asset.state === "ready" && asset.type.startsWith("video/")).map((asset) => <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" key={asset.id}><span className="text-sm">{asset.name} · {Math.round((asset.durationMs ?? 0) / 1000)} sec</span><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => addAsset(asset), "Clip added to timeline.")}>Add clip</Button></div>)}
        {(edit.edit.clips as { id: string; assetId: string; startMs: number; endMs: number }[]).map((clip, index) => <div key={clip.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><span className="text-sm">{index + 1}. {assets.find((asset) => asset.id === clip.assetId)?.name ?? clip.assetId} · {Math.round((clip.endMs - clip.startMs) / 1000)} sec</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => updateEdit([{ op: "remove", id: clip.id }]), "Clip removed.")}>Remove</Button></div>)}
      </div>
      <div className="grid gap-4 border bg-card p-4"><h3 className="font-semibold">Revisions</h3>{revisions.slice(0, 8).map((revision) => <div key={revision.id} className="flex items-center justify-between gap-3 border-t pt-2 text-sm"><span>Version {revision.version} · {new Date(revision.createdAt).toLocaleString()}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { const snapshot = await getRevision(projectId, revision.id); setRevisionDetails(`Version ${snapshot.version} · ${snapshot.revisionId ?? revision.id}`); }, "Revision loaded.")}>Inspect</Button><Button size="sm" variant="outline" disabled={busy || revision.id === edit.revisionId} onClick={() => void run(async () => { await restoreRevision(projectId, revision.id, edit.etag); await refresh(); }, "Revision restored.")}>Restore</Button></div></div>)}{revisionDetails && <p role="status" className="text-xs text-muted-foreground">{revisionDetails}</p>}{!revisions.length && <p className="text-sm text-muted-foreground">Your edit history will appear here.</p>}</div>
      <div className="grid gap-4 border bg-card p-4"><h3 className="font-semibold">Captions</h3><label className="grid gap-2 text-sm">Import SRT or VTT<textarea className="min-h-32 border bg-background p-3 font-mono text-xs" value={subtitleText} onChange={(event) => setSubtitleText(event.target.value)} placeholder="Paste subtitle text here" /></label><Button className="justify-self-start" variant="outline" disabled={busy || !subtitleText.trim()} onClick={() => void run(async () => { const parsed = await importCaptions(projectId, subtitleText, "English"); if (parsed.issues.length) throw new Error(`Please fix ${parsed.issues.length} subtitle cue(s) and try again.`); if (!edit) return; const trackId = crypto.randomUUID(); await saveCaptions(projectId, trackId, edit.etag, parsed.track); setSubtitleText(""); await refresh(); }, "Captions imported.")}>Import captions</Button>{captions.map((track) => { const cue = track.cues?.[0] as { id?: string; text?: string } | undefined; return <div key={track.id} className="grid gap-2 border-t pt-2 text-sm"><div className="flex items-center justify-between"><span>{track.language} · {track.cues?.length ?? 0} cues</span><Button size="sm" variant="ghost" disabled={busy || !edit} onClick={() => void run(async () => { if (edit && track.id) await deleteCaptions(projectId, track.id, edit.etag); await refresh(); }, "Caption track deleted.")}>Delete track</Button></div>{cue?.id && <div className="flex gap-2"><Input aria-label="Edit first caption cue" value={captionDrafts[track.id ?? ""] ?? cue.text ?? ""} onChange={(event) => setCaptionDrafts((current) => ({ ...current, [track.id ?? ""]: event.target.value }))} /><Button size="sm" variant="outline" disabled={busy || !edit} onClick={() => void run(async () => { if (edit && track.id && cue.id) await patchCaptions(projectId, track.id, edit.etag, { operations: [{ op: "update", id: cue.id, changes: { text: captionDrafts[track.id] ?? cue.text } }] }); await refresh(); }, "Caption cue updated.")}>Save cue</Button></div>}</div>; })}</div>
      <div className="grid gap-4 border bg-card p-4"><h3 className="font-semibold">Sound and thumbnail</h3><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">Voice level<input type="range" min="0" max="1" step="0.05" value={voiceLevel} onChange={(event) => setVoiceLevel(Number(event.target.value))} /></label><label className="grid gap-1 text-sm">Music level<input type="range" min="0" max="1" step="0.05" value={musicLevel} onChange={(event) => setMusicLevel(Number(event.target.value))} /></label></div><Button variant="outline" className="justify-self-start" disabled={busy} onClick={() => void run(async () => { await updateMix(projectId, edit.etag, { voice: voiceLevel, music: musicLevel }); await refresh(); }, "Sound settings saved.")}>Save sound settings</Button><Button variant="outline" className="justify-self-start" disabled={busy || !(edit.edit.clips as unknown[]).length} onClick={() => void run(async () => { const first = (edit.edit.clips as { assetId: string }[])[0]; await saveThumbnail(projectId, edit.etag, { frameMs: 0, assetId: first.assetId, title: "Reel thumbnail" }); await refresh(); }, "Thumbnail frame saved.")}>Set first clip as thumbnail</Button></div>
      <div className="grid gap-4 border bg-card p-4"><h3 className="font-semibold">Preview and export</h3><p className="text-sm text-muted-foreground">Exports run through the configured private render worker. A queued job may wait for the maintenance worker.</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || !assets.some((asset) => asset.state === "ready" && asset.type.startsWith("video/"))} onClick={() => void run(async () => { const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/")); const transcript = await getTranscript(projectId, asset?.id); setTranscriptDetails(JSON.stringify(transcript, null, 2)); }, "Transcript loaded.")}>Load transcript</Button><Button variant="outline" disabled={busy || !edit.revisionId || !assets.some((asset) => asset.state === "ready" && asset.type.startsWith("video/"))} onClick={() => void run(async () => { const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/")); if (!asset) return; await requestEditorJob(projectId, "processing-jobs", { operation: "transcribe", assetId: asset.id, revisionId: edit.revisionId }); setJobs((await listEditorJobs(projectId)).exports as Job[]); }, "Transcription queued.")}>Transcribe source</Button><Button variant="outline" disabled={busy || !edit.revisionId || !assets.some((asset) => asset.state === "ready" && asset.type.startsWith("video/"))} onClick={() => void run(async () => { const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/")); if (!asset) return; await requestEditorJob(projectId, "processing-jobs", { operation: "generate_captions", assetId: asset.id, revisionId: edit.revisionId }); setJobs((await listEditorJobs(projectId)).exports as Job[]); }, "Caption generation queued. Transcribe this source first.")}>Generate captions</Button><Button variant="outline" disabled={busy || !edit.revisionId || !assets.some((asset) => asset.state === "ready" && asset.type.startsWith("video/"))} onClick={() => void run(async () => { const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/")); if (!asset) return; await requestEditorJob(projectId, "processing-jobs", { operation: "suggest_cuts", assetId: asset.id, revisionId: edit.revisionId }); setJobs((await listEditorJobs(projectId)).exports as Job[]); }, "Cut suggestions queued. Transcribe this source first.")}>Suggest cuts</Button><Button variant="outline" disabled={busy || !edit.revisionId || !assets.some((asset) => asset.state === "ready" && asset.type.startsWith("video/"))} onClick={() => void run(async () => { const asset = assets.find((item) => item.state === "ready" && item.type.startsWith("video/")); if (!asset) return; await requestEditorJob(projectId, "processing-jobs", { operation: "clean_audio", assetId: asset.id, revisionId: edit.revisionId, options: { noiseReduction: 0.5, normalize: true } }); setJobs((await listEditorJobs(projectId)).exports as Job[]); }, "Audio cleanup queued.")}>Clean audio</Button><Button disabled={busy || !edit.revisionId} onClick={() => void run(() => queueJob("previews", "mp4"), "Preview queued.")}>Create preview</Button><Button variant="outline" disabled={busy || !edit.revisionId} onClick={() => void run(() => queueJob("exports", "mp4"), "Export queued.")}>Export MP4</Button><Button variant="outline" disabled={busy || !edit.revisionId || !catalog.includes("srt")} onClick={() => void run(() => queueJob("exports", "srt"), "Subtitle export queued.")}>Export SRT</Button></div>{jobs.map((job) => <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm"><span>{job.format ?? "Media"} · {job.state}</span><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void refreshJob(job.id)}>Refresh status</Button>{job.downloadUrl && <a className="inline-flex min-h-9 items-center border px-3 underline" href={job.downloadUrl}>Download</a>}</div></div>)}{jobDetails && <pre className="max-h-48 overflow-auto border bg-background p-3 text-xs">{jobDetails}</pre>}{transcriptDetails && <pre className="max-h-48 overflow-auto border bg-background p-3 text-xs">{transcriptDetails}</pre>}</div>
    </>}
    <details className="border bg-card p-4"><summary className="cursor-pointer font-semibold">Styles, brand kits, media library and dictionary</summary><div className="mt-4 grid gap-5 text-sm"><div><p className="font-semibold">Built-in and saved styles · {styles.length}</p>{styles.filter((style) => typeof style.id === "string" && !["classic", "bold"].includes(String(style.id))).map((style) => <div className="flex flex-wrap items-center gap-2 border-t pt-2" key={String(style.id)}><Input aria-label={`Rename ${String(style.name)}`} value={styleNames[String(style.id)] ?? String(style.name)} onChange={(event) => setStyleNames((current) => ({ ...current, [String(style.id)]: event.target.value }))} /><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await saveStyle({ name: styleNames[String(style.id)] ?? style.name, kind: style.kind, settings: style.settings }, String(style.id)); setStyles((await listStyles()).styles); }, "Style updated.")}>Update</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await removeStyle(String(style.id)); setStyles((await listStyles()).styles); }, "Style removed.")}>Delete</Button></div>)}<p className="mt-1 text-muted-foreground">Available formats · {catalog.join(", ")}</p><Button className="mt-2" size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await saveStyle({ name: "My caption style", kind: "caption", settings: { font: "Inter", position: "bottom", size: 40 } }); setStyles((await listStyles()).styles); }, "Style saved.")}>Save a starter caption style</Button></div><div><p className="font-semibold">Brand kits · {kits.length}</p>{kits.map((kit) => <div className="flex flex-wrap items-center gap-2 border-t pt-2" key={String(kit.id)}><Input aria-label={`Rename ${String(kit.name)}`} value={kitNames[String(kit.id)] ?? String(kit.name)} onChange={(event) => setKitNames((current) => ({ ...current, [String(kit.id)]: event.target.value }))} /><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await saveBrandKit({ name: kitNames[String(kit.id)] ?? kit.name, logos: kit.logos, fonts: kit.fonts, colors: kit.colors, styles: kit.styles }, String(kit.id)); setKits((await listBrandKits()).kits); }, "Brand kit updated.")}>Update</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await removeBrandKit(String(kit.id)); setKits((await listBrandKits()).kits); }, "Brand kit removed.")}>Delete</Button></div>)}<Button className="mt-2" size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { await saveBrandKit({ name: "My brand", logos: [], fonts: ["Manrope"], colors: [], styles: [] }); setKits((await listBrandKits()).kits); }, "Brand kit saved.")}>Create brand kit</Button></div><div><p className="font-semibold">Reusable library · {library.length}</p><label className="flex flex-wrap items-center gap-2"><span>Rights status</span><select className="min-h-10 border bg-background px-2" value={libraryRights} onChange={(event) => setLibraryRights(event.target.value === "licensed" ? "licensed" : "owned")}><option value="owned">I own this media</option><option value="licensed">I have a license</option></select></label><label className="flex items-start gap-2"><input type="checkbox" checked={libraryRightsConfirmed} onChange={(event) => setLibraryRightsConfirmed(event.target.checked)} />I confirm the selected rights apply to this media and its reuse.</label><Button size="sm" variant="outline" disabled={busy || !libraryRightsConfirmed || !assets.some((asset) => asset.state === "ready")} onClick={() => void run(async () => { const ready = assets.find((asset) => asset.state === "ready"); if (ready) await registerLibraryAsset({ assetId: ready.id, projectId, rights: libraryRights, rightsConfirmed: true }); setLibraryRightsConfirmed(false); setLibrary((await listLibraryAssets()).assets); }, "Ready media added to your library.")}>Add first ready asset</Button><div className="grid gap-2">{library.map((item) => <div key={String(item.id)} className="flex items-center justify-between border-t pt-2"><span>{String(item.name)}</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await removeLibraryAsset(String(item.id)); setLibrary((await listLibraryAssets()).assets); }, "Library item removed.")}>Remove</Button></div>)}</div><p className="mt-1 text-xs text-muted-foreground">Only use this when you own the media. Library entries remain scoped to your account.</p></div><div className="grid gap-2"><p className="font-semibold">Dictionary entries · JSON</p><textarea className="min-h-24 border bg-background p-2 font-mono text-xs" value={dictionaryText} onChange={(event) => setDictionaryText(event.target.value)} /><Button size="sm" variant="outline" className="justify-self-start" disabled={busy} onClick={() => void run(async () => { const entries: unknown = JSON.parse(dictionaryText); await updateDictionary({ entries }); }, "Dictionary saved.")}>Save dictionary</Button></div><div className="grid gap-2 sm:grid-cols-[1fr_auto]"><Input aria-label="Search stock media" value={stockSearch} onChange={(event) => setStockSearch(event.target.value)} /><Button variant="outline" disabled={busy} onClick={() => void run(async () => setStock((await getStockMedia(stockSearch)).assets))}>Search reference media</Button></div>{stock.map((item, index) => <p className="border-t pt-2" key={index}>{String(item.title)} · {String(item.attribution)} · {String(item.terms)} · <a className="underline" href={String(item.source)} target="_blank" rel="noreferrer">Source</a></p>)}</div></details>
  </section>;
}
