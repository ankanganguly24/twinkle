"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { z } from "zod";
import Link from "next/link";
import { hdExportTokens } from "@/features/pricing/offers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FirstCutPanel, previewEditSchema } from "./first-cut-panel";
import { ProcessedPreview } from "./processed-preview";
import { FirstCutPreview, type PreviewAudio } from "./first-cut-preview";
import { captionModes, type CaptionMode } from "@/features/editor/caption-display";
import { captionPresets, type CaptionPreset } from "@/features/editor/caption-presets";
import { saveGeneratedCaptions } from "@/features/editor/save-generated-captions";
import { getMediaCapabilities, type MediaAsset } from "@/features/media/media-client";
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
const zoomPresetSchema = z.enum(["subtle", "punch", "rhythmic", "cinematic", "dynamic"]);
const mixSettingsSchema = z.object({ noiseReduction: z.number().optional() }).passthrough();
const transcriptWords = z.object({ words: z.array(z.object({ text: z.string(), startMs: z.number(), endMs: z.number() })) });
function soundtrackMood(text: string): "uplifting" | "calm" | "reflective" {
  const lower = text.toLowerCase();
  if (/\b(proud|achieved|win|success|excited|happy|joy|confident|celebrate)\b/.test(lower)) return "uplifting";
  if (/\b(stress|anxious|overwhelmed|tired|rest|breathe|calm|slow|peace)\b/.test(lower)) return "calm";
  return "reflective";
}
export type CaptionCue = z.infer<typeof captionCue>;
type Track = { id?: string; language?: string; cues?: unknown[] };
type Job = { id: string; state: string; format?: string | null; revisionId?: string | null; createdAt?: number; stage?: string; kind?: string };

async function waitForResult(projectId: string, jobId: string, signal: AbortSignal, label: string) {
  const deadline = Date.now() + 300_000;
  let consecutiveConnectionFailures = 0;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    let job: Awaited<ReturnType<typeof getEditorJob>>;
    try {
      job = await getEditorJob(projectId, jobId);
      consecutiveConnectionFailures = 0;
    } catch (reason) {
      signal.throwIfAborted();
      const retryable = reason instanceof TypeError ||
        (reason instanceof EditorRequestError && (reason.status === 429 || reason.status >= 500));
      if (!retryable) throw reason;
      consecutiveConnectionFailures += 1;
      if (consecutiveConnectionFailures > 5) {
        throw new Error(`Connection interrupted while checking ${label}. The job may still be running; try again in a moment.`);
      }
      const delayMs = Math.min(500 * 2 ** (consecutiveConnectionFailures - 1), 8_000);
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      continue;
    }
    signal.throwIfAborted();
    if (job.state === "succeeded") return job.result;
    if (job.state === "failed" || job.state === "canceled") throw new Error(`Couldn’t finish ${label}. Try again.`);
    await new Promise<void>((resolve) => setTimeout(resolve, 2200));
  }
  throw new Error(`${label} is still processing. Check back before trying again.`);
}

export type CaptionStyleActions = { choose: (preset: CaptionPreset) => void };

export function EditorWorkspace({ projectId, assets, tool, onCues, onPreview, onTool, captionStyle, onCaptionStyle, styleActions, onStyleBusy }: { projectId: string; assets: MediaAsset[]; tool: string; onCues: (cues: CaptionCue[]) => void; onPreview: (preview: React.ReactNode) => void; onTool: (tool: string) => void; captionStyle: CaptionPreset; onCaptionStyle: (style: CaptionPreset) => void; styleActions: Ref<CaptionStyleActions>; onStyleBusy: (busy: boolean) => void }) {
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
  const [outOfTokens, setOutOfTokens] = useState(false);

  const [hookText, setHookText] = useState<string>();
  const [zoomPreset, setZoomPreset] = useState<"subtle" | "punch" | "rhythmic" | "cinematic" | "dynamic">("punch");
  const savingStyle = useRef(false);
  const viewed = useMemo(() => previewEditSchema.safeParse(edit?.edit).data, [edit]);
  const activeTrack = viewed?.tracks.find(track => track.id.startsWith("auto-")) ?? viewed?.tracks[0];
  const zooms = viewed?.elements.filter(effect => effect.kind === "zoom" && effect.enabled !== false);
  const zoomPresetApplied = zooms?.[0]?.style?.preset === `zoom-${zoomPreset}`;
  const hook = viewed?.elements.find(effect => effect.id === "opening-hook" && effect.enabled !== false);
  const mixSettings = mixSettingsSchema.parse(edit?.edit.mix ?? {});
  const cleanedRevision = (mixSettings.noiseReduction ?? 0) > 0 ? edit?.revisionId : null;
  const videoAssets = assets.filter((asset) => asset.state === "ready" && asset.type.startsWith("video/"));
  const audioAssets = assets.filter((asset) => asset.state === "ready" && asset.type.startsWith("audio/"));
  const audioElements = useMemo<PreviewAudio[]>(() => (viewed?.elements ?? []).flatMap((effect) =>
    (effect.kind === "music" || effect.kind === "effects" || effect.kind === "voice") && effect.enabled !== false && effect.assetId
      ? [{ id: effect.id, assetId: effect.assetId, startMs: effect.startMs, endMs: effect.endMs, kind: effect.kind }]
      : [],
  ), [viewed]);
  useEffect(() => {
    const ranges = viewed?.clips;
    if (!viewed || !ranges?.length) {
      onPreview(null);
      return;
    }
    if (cleanedRevision) {
      onPreview(<ProcessedPreview key={cleanedRevision} projectId={projectId} revisionId={cleanedRevision} />);
      return;
    }
    const title = viewed.elements.find(effect => effect.id === "opening-hook" && effect.enabled !== false);
    onPreview(<FirstCutPreview key={`${projectId}-${ranges.map(range => `${range.assetId}:${range.startMs}:${range.endMs}`).join(",")}`}
      projectId={projectId} ranges={ranges}
      captions={(activeTrack?.cues ?? []).filter(cue => cue.visible !== false).map(cue => ({
        ...cue, position: cue.style?.position ?? activeTrack?.style?.position,
        mode: cue.style?.mode ?? activeTrack?.style?.mode,
        style: { ...activeTrack?.style, ...cue.style },
      }))}
      zooms={viewed.elements.filter(effect => effect.kind === "zoom" && effect.enabled !== false)}
      audio={audioElements}
      title={title?.text ? { ...title, text: title.text } : undefined} />);
  }, [activeTrack, audioElements, cleanedRevision, onPreview, projectId, viewed]);
  useEffect(() => () => onPreview(null), [onPreview]);

  useEffect(() => {
    const storedPreset = captionPresets.find((preset) => preset.id === activeTrack?.style?.preset);
    if (storedPreset) onCaptionStyle(storedPreset.id);
  }, [activeTrack?.id, activeTrack?.style?.preset, onCaptionStyle]);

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

  async function transcriptionOptions(speechAnalysis = false) {
    const capabilities = await getMediaCapabilities();
    if (capabilities.hostedTranscription && !window.confirm("Allow Twinkle to send the audio from this video to its speech recognition service to create timed captions and edits?"))
      throw new Error("Audio transcription canceled.");
    return { speechAnalysis, ...(capabilities.hostedTranscription ? { allowCloudTranscription: true } : {}) };
  }

  async function generateCaptions() {
    if (!edit) return;
    // Caption generation can take long enough for another tab or editor action
    // to advance the project head. Start from the authoritative saved revision.
    let revision = await getEdit(projectId);
    setEdit(revision);
    let clips = timelineClips.parse(revision.edit.clips ?? []);
    const asset = clips.length ? assets.find((item) => item.id === clips[0].assetId) : videoAssets[0];
    if (!asset?.durationMs) throw new Error("Add a video before generating captions.");
    const controller = new AbortController();
    jobAbort.current = controller;
    for (let attempt = 0; !clips.length && attempt < 3; attempt += 1) {
      try {
        revision = await patchEdit(projectId, revision.etag, {
          operations: [{ op: "add", clip: { id: crypto.randomUUID(), assetId: asset.id, startMs: 0, endMs: asset.durationMs } }],
        });
        clips = timelineClips.parse(revision.edit.clips ?? []);
      } catch (reason) {
        if (!(reason instanceof EditorRequestError) || reason.status !== 412 || attempt === 2) throw reason;
        revision = await getEdit(projectId);
        clips = timelineClips.parse(revision.edit.clips ?? []);
      }
    }
    if (clips.length > 1 || (clips.length === 1 &&
      (clips[0]?.assetId !== asset.id || clips[0]?.startMs !== 0 || clips[0]?.endMs !== asset.durationMs))) {
      throw new Error("Automatic captions currently work on one full clip. Restore the full clip or use a subtitle file.");
    }
    setEdit(revision);
    setMessage("Listening to your video…");
    try {
      await getTranscript(projectId, asset.id);
    } catch (reason) {
      if (!(reason instanceof EditorRequestError) || ![404, 410].includes(reason.status)) throw reason;
      const job = await requestEditorJob(projectId, "processing-jobs", { operation: "transcribe", assetId: asset.id, options: await transcriptionOptions() });
      await waitForResult(projectId, job.jobId, controller.signal, "speech recognition");
    }
    setMessage("Creating timed subtitles…");
    const preset = captionPresets.find((item) => item.id === captionStyle) ?? captionPresets[0];
    const style = { ...preset.settings, preset: preset.id };
    const job = await requestEditorJob(projectId, "processing-jobs", {
      operation: "generate_captions", assetId: asset.id, options: { style },
    });
    const result = z.object({ track: captionTrack }).safeParse(await waitForResult(projectId, job.jobId, controller.signal, "captions"));
    if (!result.success || !result.data.track.cues.length) throw new Error("No speech was found in this clip.");
    const track = {
      ...result.data.track,
      style: { ...result.data.track.style, ...style },
    };
    // The transcription/render wait above is asynchronous. Merge the new track
    // onto the latest revision, retrying once if a concurrent edit wins the race.
    await saveGeneratedCaptions({
      assetId: asset.id,
      durationMs: asset.durationMs,
      readRevision: async () => {
        const latest = await getEdit(projectId);
        return { etag: latest.etag, edit: { clips: timelineClips.parse(latest.edit.clips ?? []) } };
      },
      saveTrack: (etag, value) => saveCaptions(projectId, "auto-" + asset.id, etag, value),
      track,
    });
    await refresh();
    return getEdit(projectId);
  }

  async function prepareSpeech(clips: { assetId: string }[], speechAnalysis = false) {
    const controller = new AbortController();
    jobAbort.current = controller;
    for (const assetId of new Set(clips.map(clip => clip.assetId))) {
      try {
        const stored = await getTranscript(projectId, assetId);
        if (!speechAnalysis || stored.speechAnalysisVersion === 1) continue;
      } catch (reason) {
        if (!(reason instanceof EditorRequestError) || ![404, 410].includes(reason.status)) throw reason;
      }
      setMessage("Listening to your video…");
      const job = await requestEditorJob(projectId, "processing-jobs", { operation: "transcribe", assetId, options: await transcriptionOptions(speechAnalysis) });
      await waitForResult(projectId, job.jobId, controller.signal, "speech recognition");
    }
  }

  async function toggleSpeechTiming(action: "removeFillers" | "trimPauses", enabled: boolean) {
    if (!edit || !viewed?.clips.length) throw new Error("Add a video to the timeline first.");
    if (enabled) await prepareSpeech(viewed.clips, true);
    await patchEdit(projectId, edit.etag, { action, enabled });
    await refresh();
  }

  async function applySpeechEffect(action: "autoZoom" | "hookTitle", enabled: boolean, text?: string, preset = zoomPreset) {
    if (!edit) return;
    let basis = edit;
    if (enabled && !text && action === "autoZoom" && !viewed?.tracks.some(track => track.cues.some(cue => cue.words?.length))) {
      basis = await generateCaptions() ?? edit;
    } else if (enabled && action === "hookTitle") {
      let clips = viewed?.clips ?? [];
      if (!clips.length && videoAssets[0]?.durationMs) {
        const asset = videoAssets[0];
        basis = await patchEdit(projectId, edit.etag, { operations: [
          { op: "add", clip: { id: crypto.randomUUID(), assetId: asset.id, startMs: 0, endMs: asset.durationMs } },
        ] });
        setEdit(basis);
        clips = timelineClips.parse(basis.edit.clips);
      }
      if (!text && clips.length) {
        try {
          await prepareSpeech(clips);
        } catch (reason) {
          if (!(reason instanceof EditorRequestError) || reason.status !== 503 || !viewed?.tracks.some(track => track.cues.length))
            throw reason;
        }
      }
    }
    await patchEdit(projectId, basis.etag, { action, enabled, ...(text ? { text } : {}), ...(action === "autoZoom" ? { preset } : {}) });
    await refresh();
  }

  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true); setError(""); setMessage(""); setOutOfTokens(false);
    try { await action(); if (success) setMessage(success); }
    catch (reason) {
      setMessage("");
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setOutOfTokens(reason instanceof EditorRequestError && reason.status === 402);
      setError(reason instanceof EditorRequestError && reason.status === 503
        ? "This editor service is unavailable right now. Try again later."
        : reason instanceof Error ? reason.message : "The editor request failed.");
    }
    finally { setBusy(false); }
  }

  function saveCaptionMode(mode: CaptionMode, animation?: "none" | "fade" | "pop") {
    if (!edit) return;
    void run(async () => {
      await patchEdit(projectId, edit.etag, { action: "captionMode", mode, ...(animation ? { animation } : {}) });
      await refresh();
    }, "Caption motion saved.");
  }

  useImperativeHandle(styleActions, () => ({
    choose(preset) {
      if (!edit || !activeTrack) {
        onCaptionStyle(preset);
        return;
      }
      if (busy || savingStyle.current || activeTrack.style?.preset === preset) return;
      savingStyle.current = true;
      onStyleBusy(true);
      void run(async () => {
        try {
          await patchEdit(projectId, edit.etag, { action: "captionStyle", preset });
          await refresh();
          onCaptionStyle(preset);
        } finally {
          savingStyle.current = false;
          onStyleBusy(false);
        }
      }, "Caption template applied to the timeline and export.");
    },
  }));

  async function generateThumbnail() {
    if (!edit) return;
    const clips = timelineClips.parse(edit.edit.clips ?? []);
    const asset = videoAssets[0];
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
    await waitForResult(projectId, job.jobId, controller.signal, "thumbnail");
    await refresh();
  }

  async function matchSoundtrack() {
    if (!edit) return;
    if (!audioAssets.length) throw new Error("Upload a licensed MP3 or WAV from Media first.");
    const clip = timelineClips.parse(edit.edit.clips ?? [])[0];
    if (!clip) throw new Error("Add a video clip to the timeline first.");
    let spoken = (activeTrack?.cues ?? []).map((cue) => String((cue as { text?: string }).text ?? "")).join(" ");
    try {
      const parsed = transcriptWords.safeParse(await getTranscript(projectId, clip.assetId));
      if (parsed.success) spoken = parsed.data.words.map((word) => word.text).join(" ");
    } catch { /* Existing caption text is a local fallback. */ }
    const mood = soundtrackMood(spoken);
    const matching = audioAssets.find((asset) => asset.name.toLowerCase().includes(mood))
      ?? audioAssets.find((asset) => /music|bed|soundtrack|background/i.test(asset.name))
      ?? audioAssets[0];
    const length = (edit.edit.clips as { startMs: number; endMs: number }[]).reduce((sum, item) => sum + item.endMs - item.startMs, 0);
    await patchEdit(projectId, edit.etag, { operations: [
      ...previewEditSchema.parse(edit.edit).elements.filter((element) => element.kind === "music").map((element) => ({ op: "removeElement" as const, id: element.id })),
      { op: "element" as const, element: { id: crypto.randomUUID(), kind: "music" as const, assetId: matching.id, startMs: 0, endMs: length } },
    ] });
    const refreshed = await getEdit(projectId);
    await updateMix(projectId, refreshed.etag, { music: 0.18, ducking: true });
    await refresh();
    setMessage(`Added ${matching.name} at a gentle level with voice ducking. Mood match: ${mood}.`);
  }

  async function addAutomaticEffects() {
    if (!edit) return;
    const effectTracks = audioAssets.filter((asset) => /whoosh|click|pop|impact|sfx|effect/i.test(asset.name));
    if (!effectTracks.length) throw new Error("Upload effects named whoosh, click, pop or impact in Media first.");
    const clip = timelineClips.parse(edit.edit.clips ?? [])[0];
    if (!clip) throw new Error("Add a video clip to the timeline first.");
    const parsed = transcriptWords.safeParse(await getTranscript(projectId, clip.assetId));
    if (!parsed.success) throw new Error("Generate captions first so effects can follow the spoken moments.");
    const words = parsed.data.words;
    const cues = words.filter((word) => /\b(wow|look|watch|first|big|new|here|important|amazing)\b/i.test(word.text)).slice(0, 8);
    if (!cues.length) throw new Error("No clear emphasis words were found. Add effects manually from your timeline audio library.");
    const kindFor = (word: string) => /\b(wow|amazing|big)\b/i.test(word) ? "impact" : /\b(look|watch|here)\b/i.test(word) ? "whoosh" : "click";
    const operations = cues.map((cue) => {
      const tag = kindFor(cue.text);
      const asset = effectTracks.find((item) => item.name.toLowerCase().includes(tag)) ?? effectTracks[0];
      const startMs = Math.max(0, cue.startMs - clip.startMs);
      return { op: "element" as const, element: { id: crypto.randomUUID(), kind: "effects" as const, assetId: asset.id, startMs, endMs: Math.min(startMs + 1200, cue.endMs - clip.startMs + 1600) } };
    });
    const bounded = operations.filter((operation) => operation.element.endMs > operation.element.startMs && operation.element.endMs <= clip.endMs - clip.startMs);
    if (!bounded.length) throw new Error("The detected moments fall outside this timeline clip.");
    await updateEdit(bounded);
    setMessage(`Added ${bounded.length} sound effects at transcript emphasis moments. Listen through and adjust before export.`);
  }

  async function placeAudio(asset: MediaAsset, kind: "music" | "effects") {
    if (!edit) return;
    const clipLength = (edit.edit.clips as { startMs: number; endMs: number }[]).reduce((sum, clip) => sum + clip.endMs - clip.startMs, 0);
    if (!clipLength) throw new Error("Add a video clip to the timeline first.");
    await updateEdit([{ op: "element", element: {
      id: crypto.randomUUID(), kind, assetId: asset.id, startMs: 0,
      endMs: kind === "music" ? clipLength : Math.min(clipLength, 1800),
    } }]);
    if (kind === "music") {
      const updated = await getEdit(projectId);
      await updateMix(projectId, updated.etag, { music: 0.18, ducking: true });
      await refresh();
    }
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
  async function queueJob(endpoint: "previews" | "exports", format: string, resolution = "720p") {
    if (!edit?.revisionId) throw new Error("Add a ready media clip and save an edit revision first.");
    await requestEditorJob(projectId, endpoint, { revisionId: edit.revisionId, format, resolution, fps: 30, preset: "standard" });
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
    {error && <p role="alert" className="border border-primary bg-secondary p-3 text-sm">{error}{outOfTokens && <> <Link className="font-semibold underline" href="/dashboard/plans#coupon">See token options</Link>.</>}</p>}
    {message && <p role="status" className="border bg-card p-3 text-sm">{message}</p>}
    {edit && <>
      {tool === "ai" && <>
        <h3 className="text-xl font-semibold">AI Tools</h3>
        <div className="grid gap-4 divide-y border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <p className="font-semibold">AI Captions</p>
            <Button variant="outline" onClick={() => onTool("captions")}>Open captions</Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div><p className="font-semibold">AI Auto Zooms</p><p className="text-sm text-muted-foreground">Punch in on key spoken moments.</p></div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-sm">Zoom style
                <select className="ml-2 min-h-10 border bg-background px-2" value={zoomPreset} onChange={(event) => {
                  const parsed = zoomPresetSchema.safeParse(event.target.value);
                  if (parsed.success) setZoomPreset(parsed.data);
                }}>
                  <option value="subtle">Subtle</option><option value="punch">Punch</option><option value="rhythmic">Rhythmic</option><option value="cinematic">Cinematic</option><option value="dynamic">Dynamic</option>
                </select>
              </label>
              <Button variant="outline" disabled={busy} onClick={() => void run(
                () => applySpeechEffect("autoZoom", !zooms?.length || !zoomPresetApplied, undefined, zoomPreset),
                !zooms?.length || !zoomPresetApplied ? "Auto zooms applied to your timeline." : "Auto zooms removed.",
              )}>{zooms?.length ? zoomPresetApplied ? "Remove auto zooms" : "Apply this zoom style" : "Apply auto zooms"}</Button>
            </div>
          </div>
          <div className="grid gap-3 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="font-semibold">AI Hook Title</p><p className="text-sm text-muted-foreground">Compares candidate hooks using the transcript of your edit.</p></div>
              <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
                await applySpeechEffect("hookTitle", true);
                setHookText(undefined);
              }, "Opening title saved.")}>Suggest title</Button>
            </div>
            <label className="grid gap-1 text-sm">Opening title
              <Input value={hookText ?? hook?.text ?? ""} maxLength={90}
                onChange={event => setHookText(event.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || !(hookText ?? hook?.text)?.trim()}
                onClick={() => void run(() => applySpeechEffect("hookTitle", true, (hookText ?? hook?.text)?.trim()), "Opening title saved.")}>Save title</Button>
              {hook && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => {
                await applySpeechEffect("hookTitle", false);
                setHookText(undefined);
              }, "Opening title removed.")}>Remove title</Button>}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-semibold">Clean up speech</p><p className="text-sm text-muted-foreground">Reduce background noise and balance the voice level.</p></div>
            <Switch aria-label="Clean up speech" checked={Number(mixSettings.noiseReduction ?? 0) > 0}
              disabled={busy || !edit.revisionId}
              onCheckedChange={(checked) => void run(async () => {
                await updateMix(projectId, edit.etag, { noiseReduction: checked ? 0.5 : 0, normalize: checked });
                await refresh();
              }, checked ? "Speech cleanup is on. The preview is rendering." : "Speech cleanup is off.")} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t py-4">
            <div><p className="font-semibold">Remove filler words</p><p className="text-sm text-muted-foreground">Cuts clear ums and uhs from the video. Turn it off to restore them.</p></div>
            <Switch aria-label="Remove filler words" checked={!!(viewed?.speechTiming?.fillers || viewed?.fillerCleanup)} disabled={busy || !viewed?.clips.length}
              onCheckedChange={enabled => void run(() => toggleSpeechTiming("removeFillers", enabled), enabled ? "Filler words removed from your timeline." : "Filler words restored.")} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t py-4">
            <div><p className="font-semibold">Trim long pauses</p><p className="text-sm text-muted-foreground">
              {viewed?.speechTiming?.pauses ? `${viewed.speechTiming.pauses} pauses shortened.` : "Shorten gaps between spoken phrases."}
            </p></div>
            <Switch aria-label="Trim long pauses" checked={!!viewed?.speechTiming?.pauses}
              disabled={busy || !viewed?.clips.length}
              onCheckedChange={enabled => void run(() => toggleSpeechTiming("trimPauses", enabled), enabled ? "Long pauses shortened." : "Pauses restored.")} />
          </div>
        </div>
        <FirstCutPanel projectId={projectId} edit={edit} jobs={jobs} refresh={refresh} />
      </>}
      <div hidden={tool !== "cut"} className="grid gap-4 [&[hidden]]:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Timeline · {(edit.edit.clips as unknown[]).length} clips</h3><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy || !edit.revisionId || !videoAssets.length} onClick={() => void run(async () => { const asset = videoAssets[0]; if (!asset) return; await requestEditorJob(projectId, "processing-jobs", { operation: "suggest_cuts", assetId: asset.id, revisionId: edit.revisionId }); setJobs((await listEditorJobs(projectId)).exports as Job[]); }, "Cut suggestions queued. Transcribe this source first.")}>Suggest cuts</Button></div><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { setEdit(await replaceEdit(projectId, edit.etag, edit.edit)); await refresh(); }, "Complete draft saved.")}>Save full draft</Button></div><label className="flex items-center gap-2 text-sm">Frame <select className="min-h-10 border bg-background px-2" value={String((edit.edit.framing as { ratio?: string } | undefined)?.ratio ?? "9:16")} onChange={(event) => void run(() => updateEdit([{ op: "frame", framing: { ratio: event.target.value, mode: "fit", safeArea: true } }]), "Frame updated.")}><option>9:16</option><option>4:5</option><option>1:1</option><option>16:9</option></select></label></div>
        {!videoAssets.length && <p className="text-sm text-muted-foreground">Add a ready video from Media to start your timeline.</p>}
        {videoAssets.map((asset) => <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" key={asset.id}><span className="text-sm">{asset.name} · {Math.round((asset.durationMs ?? 0) / 1000)} sec</span><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => addAsset(asset), "Clip added to timeline.")}>Add clip</Button></div>)}
        {(edit.edit.clips as { id: string; assetId: string; startMs: number; endMs: number }[]).map((clip, index) => <div key={clip.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><span className="text-sm">{index + 1}. {assets.find((asset) => asset.id === clip.assetId)?.name ?? clip.assetId} · {Math.round((clip.endMs - clip.startMs) / 1000)} sec</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => updateEdit([{ op: "remove", id: clip.id }]), "Clip removed.")}>Remove</Button></div>)}
      </div>
      <div hidden={tool !== "cut"} className="grid gap-4 [&[hidden]]:hidden"><h3 className="font-semibold">Revisions</h3>{revisions.slice(0, 8).map((revision) => <div key={revision.id} className="flex items-center justify-between gap-3 border-t pt-2 text-sm"><span>Version {revision.version} · {new Date(revision.createdAt).toLocaleString()}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => { const snapshot = await getRevision(projectId, revision.id); setRevisionDetails(`Version ${snapshot.version} · ${snapshot.revisionId ?? revision.id}`); }, "Revision loaded.")}>Inspect</Button><Button size="sm" variant="outline" disabled={busy || revision.id === edit.revisionId} onClick={() => void run(async () => { await restoreRevision(projectId, revision.id, edit.etag); await refresh(); }, "Revision restored.")}>Restore</Button></div></div>)}{revisionDetails && <p role="status" className="text-xs text-muted-foreground">{revisionDetails}</p>}{!revisions.length && <p className="text-sm text-muted-foreground">Your edit history will appear here.</p>}</div>
      <div hidden={tool !== "captions"} className="space-y-4 border-t pt-4">
        <Button disabled={busy} onClick={() => void run(async () => { await generateCaptions(); }, "Captions are ready.")}>Generate captions</Button>
        <p className="text-sm text-muted-foreground">Turn the speech in your video into timed subtitles.</p>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold">Caption motion</legend>
          <div className="flex flex-wrap gap-2">
            {captionModes.map(mode => <Button key={mode} size="sm" variant="outline" disabled={busy || !activeTrack}
              aria-pressed={(activeTrack?.style?.mode ?? "line") === mode} onClick={() => saveCaptionMode(mode)}>
              {{ line: "Full line", word: "Word by word", highlight: "Highlight each word" }[mode]}
            </Button>)}
          </div>
          {!activeTrack?.cues.some(cue => cue.words?.length) && <p className="text-xs text-muted-foreground">Generate captions from speech to use word timing.</p>}
        </fieldset>
        <fieldset className="grid gap-2 border-t pt-3">
          <legend className="mb-2 text-sm font-semibold">Entrance motion</legend>
          <div className="flex flex-wrap gap-2">
            {(["none", "fade", "pop"] as const).map(animation => <Button key={animation} size="sm" variant="outline" disabled={busy || !activeTrack}
              aria-pressed={(activeTrack?.style?.animation ?? "none") === animation}
              onClick={() => saveCaptionMode(captionModes.find(mode => mode === activeTrack?.style?.mode) ?? "line", animation)}>
              {{ none: "Still", fade: "Soft fade", pop: "Pop" }[animation]}
            </Button>)}
          </div>
        </fieldset>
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
      <div hidden={tool !== "sound"} className="grid gap-4 [&[hidden]]:hidden">
        <h3 className="font-semibold">Sound mix</h3>
        <p className="text-sm text-muted-foreground">Music suggestions use transcript wording and audio you upload. Sound effects are placed at clear emphasis words. Listen through before export.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || !edit.revisionId || !audioAssets.length} onClick={() => void run(matchSoundtrack)}>Match a soundtrack</Button>
          <Button variant="outline" disabled={busy || !edit.revisionId || !audioAssets.length} onClick={() => void run(addAutomaticEffects)}>Add sound effects</Button>
          <Button variant="outline" onClick={() => onTool("media")}>Upload music / effects</Button>
        </div>
        {!audioAssets.length && <p className="text-sm text-muted-foreground">Upload MP3 or WAV music/effects you have permission to use from Media.</p>}
        {audioAssets.map((asset) => <div key={asset.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"><span>{asset.name} · {asset.durationMs ? `${Math.round(asset.durationMs / 1000)} sec` : "audio"}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => placeAudio(asset, "music"), "Music added and ducking enabled.")}>Add music</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => placeAudio(asset, "effects"), "Effect added to the start of the timeline.")}>Add effect</Button></div></div>)}
        <div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">Voice level<input type="range" min="0" max="1" step="0.05" value={voiceLevel} onChange={(event) => setVoiceLevel(Number(event.target.value))} /></label><label className="grid gap-1 text-sm">Music level<input type="range" min="0" max="1" step="0.05" value={musicLevel} onChange={(event) => setMusicLevel(Number(event.target.value))} /></label></div>
        <Button variant="outline" className="justify-self-start" disabled={busy} onClick={() => void run(async () => { await updateMix(projectId, edit.etag, { voice: voiceLevel, music: musicLevel, ducking: true }); await refresh(); }, "Sound settings saved with voice ducking.")}>Save sound settings</Button>
      </div>
      <div hidden={tool !== "export"} className="grid gap-4 [&[hidden]]:hidden"><h3 className="font-semibold">Preview and export</h3><p className="text-sm text-muted-foreground">Preview and 720p export are free. 1080p costs {hdExportTokens} tokens the first time you export this saved edit. <Link className="underline" href="/dashboard/plans#coupon">View token balance</Link>.</p><div className="flex flex-wrap gap-2"><Button disabled={busy || !edit.revisionId} onClick={() => void run(() => queueJob("previews", "mp4"), "Preview queued.")}>Create preview</Button><Button variant="outline" disabled={busy || !edit.revisionId} onClick={() => void run(() => queueJob("exports", "mp4"), "Export queued.")}>Export MP4 · 720p</Button><Button variant="outline" disabled={busy || !edit.revisionId} onClick={() => void run(() => queueJob("exports", "mp4", "1080p"), "1080p export queued.")}>Export MP4 · 1080p</Button><Button variant="outline" disabled={busy || !edit.revisionId || !catalog.includes("srt")} onClick={() => void run(() => queueJob("exports", "srt"), "Subtitle export queued.")}>Export SRT</Button><Button variant="outline" disabled={busy} onClick={() => void run(generateThumbnail, "Thumbnail ready to download.")}>Generate a thumbnail</Button></div>{jobs.map((job) => <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm"><span>{job.format ?? "Media"} · {job.state}</span><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void refreshJob(job.id)}>Refresh status</Button>{job.state === "succeeded" && job.format && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => downloadEditorOutput(projectId, job.id))}>Download</Button>}</div></div>)}</div>
    </>}
  </section>;
}
