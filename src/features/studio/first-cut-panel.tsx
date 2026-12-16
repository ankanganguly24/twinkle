"use client";

import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { captionModes } from "@/features/editor/caption-display";
import { fastFitnessTip, firstCut, reviewCommand } from "@/features/editor/auto-edit-schema";
import {
  getEditorJob, requestEditorJob, retryEditorJob, patchEdit, patchCaptions, downloadEditorOutput,
  type SavedEdit,
} from "@/features/editor/editor-client";
import type { MediaAsset } from "@/features/media/media-client";

const cueWord = z.object({ text: z.string(), startMs: z.number(), endMs: z.number() }).passthrough();
const positionSchema = z.enum(["top", "center", "bottom"]);
export const previewEditSchema = z.object({
  firstCut: firstCut.optional(),
  clips: z.array(z.object({ assetId: z.string(), startMs: z.number(), endMs: z.number() })),
  tracks: z.array(z.object({
    id: z.string(),
    style: z.object({ position: positionSchema.optional(), mode: z.enum(captionModes).optional(), animation: z.enum(["none", "fade", "pop"]).optional(), preset: z.string().optional() }).optional(),
    cues: z.array(z.object({
      id: z.string(), text: z.string(), visible: z.boolean().optional(),
      startMs: z.number(), endMs: z.number(), words: z.array(cueWord).optional(),
      style: z.object({ position: positionSchema.optional(), mode: z.enum(captionModes).optional(), animation: z.enum(["none", "fade", "pop"]).optional(), preset: z.string().optional() }).optional(),
    })),
  })),
  elements: z.array(z.object({ id: z.string(), kind: z.string(), assetId: z.string().optional(), text: z.string().optional(), enabled: z.boolean().optional(), style: z.object({ preset: z.string().optional(), size: z.number().optional() }).optional(), startMs: z.number(), endMs: z.number() })),
});
const status = z.object({
  state: z.string(),
  progress: z.number(),
  result: z.object({ edit: previewEditSchema, baseVersion: z.number() }).nullish(),
});
type Command = z.infer<typeof reviewCommand>;
type Job = { id: string; state: string; stage?: string; kind?: string; revisionId?: string | null; format?: string | null; createdAt?: number };

function commandFor(text: string, inactive: { id: string }[]): Command | string {
  const note = text.toLowerCase().trim().replace(/[.!?]+$/, "");
  if (/^(move|put) (the )?(captions|subtitles) (up|at the top|to the top)$/.test(note))
    return { action: "setCaptionPosition", position: "top" };
  if (/^(move|put) (the )?(captions|subtitles) (down|at the bottom|to the bottom)$/.test(note))
    return { action: "setCaptionPosition", position: "bottom" };
  if (/^(remove|mute|turn off) (the )?(music|soundtrack)$/.test(note)) return { action: "removeMusic" };
  if (/^restore (that|the|last) cut$/.test(note)) {
    if (inactive.length === 1) return { action: "setCut", cutId: inactive[0].id, active: true };
    return inactive.length ? "Choose the cut you want to restore in the list." : "There are no cuts to restore.";
  }
  return 'Try “move the captions up,” “remove music,” or choose a cut to restore.';
}

export type PreviewEdit = z.infer<typeof previewEditSchema>;

export function FirstCutPanel({ projectId, edit, assets, jobs, refresh, onProposal }: {
  projectId: string;
  edit: SavedEdit;
  assets: MediaAsset[];
  jobs: Job[];
  refresh: () => Promise<void>;
  onProposal: (proposal: PreviewEdit | null) => void;
}) {
  const [detail, setDetail] = useState<z.infer<typeof status> | null>(null);
  const [busy, setBusy] = useState(false);
  const [autoApply, setAutoApply] = useState(false);
  const [notice, setNotice] = useState("");
  const [request, setRequest] = useState("");
  const [pending, setPending] = useState<{ command: Command; etag: string } | null>(null);
  const [wordEdit, setWordEdit] = useState<{ cue: string; index: number; value: string } | null>(null);
  const job = jobs.filter(item => item.stage === "first-cut").sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0];
  const jobId = job?.state === "expired" ? undefined : job?.id;

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (!jobId) return;
      try {
        const result = status.parse(await getEditorJob(projectId, jobId));
        if (!active) return;
        setDetail(result);
        if (autoApply && result.state === "succeeded" && result.result?.baseVersion === edit.version) {
          setAutoApply(false);
          await patchEdit(projectId, edit.etag, { action: "applyFirstCut", jobId });
          await refresh();
          return;
        }
        if (result.state === "queued" || result.state === "running") timer = setTimeout(poll, 2000);
      } catch {
        if (active) setNotice("Couldn’t check the first cut. Refresh to try again.");
      }
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [autoApply, edit.etag, edit.version, projectId, jobId, job?.state, refresh]);

  const saved = previewEditSchema.safeParse(edit.edit).data;
  const proposal = jobId && detail?.state === "succeeded" && detail.result?.baseVersion === edit.version
    ? detail.result.edit : null;
  const viewed = proposal ?? saved;
  const track = viewed?.tracks[0];
  const cuts = viewed?.firstCut?.cuts ?? [];
  const trimEnabled = autoApply || !!saved?.firstCut?.cuts.some(cut => !cut.active);
  useEffect(() => {
    onProposal(proposal ?? null);
    return () => onProposal(null);
  }, [onProposal, proposal]);
  const exports = jobs.filter(item => item.kind === "exports" && item.revisionId === edit.revisionId && item.format !== "srt");
  const eligible = assets.filter(asset => asset.type.startsWith("video/") && !!asset.durationMs && asset.durationMs <= 90000 && asset.size <= 256 * 1024 ** 2);
  const asset = eligible.find(item => item.id === saved?.clips[0]?.assetId) ?? eligible[0];
  const queued = detail?.state === "running" || detail?.state === "queued" || job?.state === "queued" && !detail;
  async function act(action: () => Promise<void>, message?: string) {
    setBusy(true);
    setNotice("");
    try { await action(); if (message) setNotice(message); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Couldn’t complete that action."); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const command = commandFor(request, cuts.filter(cut => !cut.active));
    setNotice(typeof command === "string" ? command : "");
    setPending(typeof command === "string" ? null : { command, etag: edit.etag });
  }

  return (
    <section className="grid gap-4 border bg-card p-4 md:p-5" aria-labelledby="first-cut-heading">
      <h3 className="text-xl font-semibold" id="first-cut-heading">Trim long pauses</h3>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <div><p className="font-semibold">Trim long pauses</p><p className="text-sm text-muted-foreground">Apply safe pause cuts automatically. Undo them with this switch.</p></div>
        <Switch aria-label="Trim long pauses"
          checked={trimEnabled}
          disabled={busy || queued && !autoApply || !asset && !trimEnabled}
          onCheckedChange={(checked) => {
            if (checked) {
              setAutoApply(true);
              void act(async () => {
                if (!asset) throw new Error("Add a cloud video before trimming pauses.");
                await requestEditorJob(projectId, "processing-jobs", {
                  operation: "auto_edit", assetId: asset.id,
                  autoEdit: { templateId: fastFitnessTip.id, templateVersion: fastFitnessTip.version, baseVersion: edit.version, allowAI: false },
                }, `first-cut-v1-${edit.version}-${asset.id}-0`);
                setDetail(null);
                await refresh();
              });
            } else {
              setAutoApply(false);
              const removed = saved?.firstCut?.cuts.filter(cut => !cut.active) ?? [];
              if (removed.length) void act(async () => {
                let current = edit;
                for (const cut of removed) current = await patchEdit(projectId, current.etag, { action: "setCut", cutId: cut.id, active: true });
                await refresh();
              }, "All trimmed pauses were restored.");
            }
          }} />
      </div>
      {queued && <p role="status">{(detail?.progress ?? 0) >= 55 ? "Preparing your first cut…" : "Analyzing your footage…"} {detail?.progress ?? 0}%</p>}
      {(detail?.state === "failed" || detail?.state === "canceled") && jobId && <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm">The first cut couldn’t finish.</p>
        <Button variant="outline" disabled={busy} onClick={() => void act(async () => {
          await retryEditorJob(projectId, jobId); setDetail(null); await refresh();
        })}>Retry first cut</Button>
      </div>}
      {cuts.length > 0 && <ul className="grid gap-2" aria-label="Cut decisions">
        {cuts.map(cut => <li className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm" key={cut.id}>
          <span>{cut.kind === "pause" ? "Quiet pause" : "Repeated phrase"} · {(cut.startMs / 1000).toFixed(1)}–{(cut.endMs / 1000).toFixed(1)}s · {cut.active ? "Kept" : "Cut"} · {cut.confidence} confidence</span>
          {!proposal && <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(async () => {
            await patchEdit(projectId, edit.etag, { action: "setCut", cutId: cut.id, active: !cut.active });
            await refresh();
          }, cut.active ? "Cut applied." : "Cut restored.")}>{cut.active ? "Cut this range" : "Restore this cut"}</Button>}
        </li>)}
      </ul>}
      {!proposal && saved?.firstCut && <>
        <details className="border-t pt-2">
          <summary className="cursor-pointer text-sm font-semibold">Edit caption words</summary>
          <div className="grid max-h-56 gap-2 overflow-auto py-2">
            {track?.cues.map(cue => <div className="flex flex-wrap gap-1" key={cue.id}>
              {cue.words?.map((word, index) => <Button key={word.startMs} size="sm" variant="outline"
                onClick={() => setWordEdit({ cue: cue.id, index, value: word.text })}>{word.text}</Button>)}
            </div>)}
          </div>
          {wordEdit && track && <form className="flex flex-wrap gap-2" onSubmit={event => {
            event.preventDefault();
            const cue = track.cues.find(c => c.id === wordEdit.cue);
            if (!cue?.words) return;
            const words = cue.words.map((word, index) => index === wordEdit.index ? { ...word, text: wordEdit.value.trim() } : word);
            void act(async () => {
              await patchCaptions(projectId, track.id, edit.etag, { operations: [{ op: "update", id: cue.id, changes: { text: words.map(w => w.text).join(" "), words } }] });
              setWordEdit(null);
              await refresh();
            }, "Caption updated.");
          }}><Input aria-label="Caption word" value={wordEdit.value} required maxLength={120} onChange={event => setWordEdit({ ...wordEdit, value: event.target.value })} />
            <Button size="sm" disabled={busy || !wordEdit.value.trim()}>Save word</Button></form>}
        </details>
        <form className="grid gap-2 border-t pt-3" onSubmit={submit}>
          <label className="grid gap-1 text-sm">Request a change
            <Input value={request} maxLength={120} onChange={event => { setRequest(event.target.value); setPending(null); }}
              placeholder="Move the captions up" required />
          </label>
          <Button variant="outline" className="justify-self-start" disabled={busy}>Review change</Button>
        </form>
        {pending && <div className="flex flex-wrap items-center gap-2 border bg-secondary p-3 text-sm">
          <span>{pending.command.action === "setCaptionPosition" ? `Move captions to the ${pending.command.position}.` :
            pending.command.action === "setCut" ? "Restore the removed range." : "Mute the soundtrack."}</span>
          <Button size="sm" disabled={busy} onClick={() => void act(async () => {
            await patchEdit(projectId, pending.etag, pending.command); setPending(null); await refresh();
          }, "Change saved.")}>Apply change</Button>
        </div>}
        <Button className="justify-self-start" disabled={busy || !edit.revisionId} onClick={() => void act(async () => {
          await requestEditorJob(projectId, "exports", {
            revisionId: edit.revisionId, format: "mp4",
          }, `first-cut-export-${edit.revisionId}`);
          await refresh();
        }, "MP4 export queued.")}>Export approved cut</Button>
        {exports.map(item => <div key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span>MP4 · {item.state}</span>
          <Button size="sm" variant="outline" onClick={() => void act(refresh)}>Check export</Button>
          {item.state === "failed" && <Button size="sm" variant="outline" onClick={() => void act(async () => {
            await retryEditorJob(projectId, item.id); await refresh();
          })}>Retry export</Button>}
          {item.state === "succeeded" && item.format === "mp4" &&
            <Button size="sm" variant="outline" onClick={() => void act(() => downloadEditorOutput(projectId, item.id))}>Download MP4</Button>}
        </div>)}
      </>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
    </section>
  );
}
