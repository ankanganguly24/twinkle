"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Captions, Clapperboard, ExternalLink, Film, Palette, Pencil, Save, SlidersHorizontal, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toaster";
import { getSavedProject, updateSavedProject, type SavedProject } from "@/features/projects/project-client";
import { listProjectAssets, requestAssetPlayback, type MediaAsset } from "@/features/media/media-client";
import type { Profile } from "@/features/account/profile";
import { useDashboard } from "./dashboard-state";
import { addCreatorContext, type ReelBrief } from "./reel-brief";
import { ReferenceDate } from "./discovery";
import { ProjectMediaPanel } from "./project-media";
import { ProjectIntake } from "./project-intake";
import { EditBrief } from "./edit-brief";
import { Camera } from "./camera";
import { CaptionOverlay, CreativeTools, type CaptionStyle } from "./creative-tools";
import { EditorWorkspace, type CaptionCue } from "./editor-workspace";

const projectsHref = "/dashboard/projects/drafts";
const tools = [
  { id: "style", title: "Style", icon: Palette },
  { id: "captions", title: "Captions", icon: Captions },
  { id: "ai", title: "AI Tools", icon: Sparkles },
  { id: "broll", title: "B-rolls", icon: Film },
  { id: "cut", title: "Timeline", icon: Clapperboard },
  { id: "sound", title: "Sound", icon: SlidersHorizontal },
  { id: "script", title: "Script", icon: Film },
  { id: "media", title: "Media", icon: Film },
] as const;

export function EditorPage({ profile }: { profile: Profile }) {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("project");
  const { brief } = useDashboard();
  const back = () => router.push(projectsHref);
  if (!id) return <ProjectIntake preparedBrief={params.get("brief") ? brief ?? undefined : undefined} onBack={back} />;
  return <SavedEditor key={id} id={id} initialTool={params.get("tool") === "captions" ? "captions" : "cut"} profile={profile} />;
}

function SavedEditor({ id, initialTool, profile }: { id: string; initialTool: "cut" | "captions"; profile: Profile }) {
  const router = useRouter();
  const toast = useToast();
  const { projectFiles } = useDashboard();
  const files = projectFiles[id];
  const [project, setProject] = useState<SavedProject | null>(null);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([getSavedProject(id), listProjectAssets(id)]).then(([saved, media]) => {
      if (!active) return;
      setProject(saved.project);
      setAssets(media.assets);
      setLoaded(true);
    }).catch(() => { if (active) setLoadError("Couldn’t open this project."); });
    return () => { active = false; };
  }, [id, retry]);

  const ready = assets?.filter((asset) => asset.state === "ready" && asset.type.startsWith("video/")) ?? [];
  const checking = !!assets?.some((asset) => ["reserved", "importing", "processing"].includes(asset.state));

  const reloadAssets = useCallback(async () => {
    try {
      const result = await listProjectAssets(id);
      setAssets(result.assets);
    } catch {
      toast({ variant: "error", message: "Couldn’t refresh project footage." });
    }
  }, [id, toast]);

  useEffect(() => {
    if (!checking || !project) return;
    const timer = setInterval(() => void reloadAssets(), 5000);
    return () => clearInterval(timer);
  }, [checking, project, reloadAssets]);

  if (loadError) return <div className="grid justify-items-start gap-3"><p role="alert">{loadError}</p><Button onClick={() => { setLoadError(""); setRetry((count) => count + 1); }}>Try again</Button><Link href={projectsHref} className="underline">Back to Projects</Link></div>;
  if (!project || !loaded) return <div role="status" className="grid gap-4"><span className="sr-only">Opening project…</span><div className="h-10 w-52 bg-muted motion-safe:animate-pulse" /><div className="h-72 border bg-card motion-safe:animate-pulse" /></div>;
  if (!ready.length && !files?.length) return <>
    <ProjectIntake existing={project} checking={checking} onBack={() => router.push(projectsHref)} onUploaded={() => void reloadAssets()} />
    {assets.length > 0 && <section className="mx-auto mt-4 max-w-3xl border bg-card p-4" aria-label="Saved footage">
      <h2 className="mb-3 text-xl">Saved footage</h2>
      <ProjectMediaPanel projectId={id} assets={assets} setAssets={setAssets} compact />
    </section>}
  </>;
  return <EditingDesk profile={profile} project={project} initialTool={initialTool} files={files ?? []} assets={assets} setAssets={setAssets} />;
}

function EditingDesk({ profile, project, initialTool, files, assets, setAssets }: {
  profile: Profile; project: SavedProject; initialTool: "cut" | "captions";
  files: File[]; assets: MediaAsset[]; setAssets: React.Dispatch<React.SetStateAction<MediaAsset[]>>;
}) {
  const toast = useToast();
  const { setProjectFiles } = useDashboard();
  const [previewSource, selectPreviewSource] = useState("");
  const [playhead, setPlayhead] = useState({ time: 0, duration: 0 });
  const player = useRef<HTMLVideoElement>(null);
  const [tool, setTool] = useState<string>(initialTool);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>("clean");
  const [caption, setCaption] = useState("");
  const [cues, setCues] = useState<CaptionCue[]>([]);
  const activeCaption = cues.find((cue) => cue.startMs <= playhead.time * 1000 && cue.endMs > playhead.time * 1000);
  const isPreviewTool = ["style", "ai", "broll"].includes(tool);
  const [current, change] = useState<ReelBrief>(() => project.brief ? { ...project.brief, title: project.title } : addCreatorContext({
    title: project.title, script: "", shots: [""], why: "",
  }, profile));
  const [directions, setDirections] = useState(project.brief?.directions ?? "");
  const [version, setVersion] = useState(project.version);
  const [saving, setSaving] = useState(false);
  const ready = assets.filter((asset) => asset.state === "ready" && asset.type.startsWith("video/"));
  const fieldClass = "mt-2 w-full border bg-background p-3 text-sm";
  async function saveProject() {
    setSaving(true);
    try {
      const result = await updateSavedProject(project.id, '"' + version + '"', { title: current.title, brief: { ...current, directions } });
      setVersion(result.project.version);
      toast({ variant: "success", message: "Project saved." });
    } catch {
      toast({ variant: "error", message: "Couldn’t save your project. Your changes are still here." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <form className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-4" onSubmit={(event) => { event.preventDefault(); if (!saving && current.title.trim()) void saveProject(); }}>
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild variant="outline" size="icon" aria-label="Back to Projects"><Link href={projectsHref}><ArrowLeft /></Link></Button>
          <h1 className="sr-only">{current.title || "Untitled video"}</h1>
          <label className="flex min-w-0 items-center gap-2">
            <span className="sr-only">Project name</span>
            <Input
              className="h-11 min-w-0 text-base font-semibold sm:w-68"
              maxLength={120}
              placeholder="Untitled video"
              value={current.title}
              onChange={(event) => change({ ...current, title: event.target.value })}
            />
            <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </label>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="outline" disabled={saving || !current.title.trim()}><Save /> {saving ? "Saving…" : "Save"}</Button>
          <Button type="button" onClick={() => setTool("export")}>Export</Button>
        </div>
      </form>
      <Tabs value={tool} onValueChange={setTool} className="min-w-0 gap-4">
        <TabsList aria-label="Editor tools" className="group-data-[orientation=horizontal]/tabs:h-auto w-full flex-wrap justify-start gap-1 border bg-card p-2">
          {tools.map(({ id, title, icon: Icon }) => <TabsTrigger key={id} value={id} className="h-auto min-h-10 flex-none px-3 data-[state=active]:bg-secondary data-[state=active]:shadow-none"><Icon /> {title}</TabsTrigger>)}
          <TabsTrigger value="export" className="sr-only focus:not-sr-only">Export</TabsTrigger>
        </TabsList>
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="min-w-0 border bg-card p-4 xl:sticky xl:top-20" aria-label="Video preview">
            <FootagePreview projectId={project.id} files={files} assets={ready} selection={previewSource}
              onSelect={selectPreviewSource} player={player} onPlaybackChange={setPlayhead}
              overlay={<CaptionOverlay style={captionStyle} text={activeCaption?.text ?? (!cues.length || tool === "style" ? caption : "")} sample={tool === "style"} />} />
          </section>
          <div className={`min-w-0 border bg-card ${tool === "media" ? "order-first xl:order-none" : ""}`}>
          <CreativeTools style={captionStyle} onStyle={setCaptionStyle} caption={caption} onCaption={setCaption} position={playhead.time} onTool={setTool} canGenerate={ready.length > 0} onMedia={() => setTool("media")} />
          <div hidden={tool !== "media"} className="min-w-0 p-4" id="editor-media">
            <div className="mb-4 flex flex-wrap items-end gap-2">
              <label className="grid w-full min-w-0 gap-2 text-sm font-semibold">Add footage for local preview
                <Input type="file" className="h-auto min-h-11 bg-background py-2" accept="video/*" multiple onChange={(event) => {
                  const added = Array.from(event.currentTarget.files ?? []);
                  event.currentTarget.value = "";
                  if (added.some((file) => !file.type.startsWith("video/") || !file.size) || files.length + added.length > 6) {
                    toast({ variant: "error", message: "Choose up to six non-empty video clips in total." });
                  } else if (added.length) {
                    setProjectFiles(project.id, [...files, ...added]);
                  }
                }} />
              </label>
              <Camera label="Record a take" disabled={files.length >= 6} onCapture={(file) => setProjectFiles(project.id, [...files, file])} />
            </div>
            <ProjectMediaPanel projectId={project.id} assets={assets} setAssets={setAssets} suggestedFile={files[Number(previewSource)] ?? files[0]} />
          </div>
          <TabsContent value="script" className="grid gap-4 p-4">
          <label className="text-sm font-semibold">
            What to say
            <textarea
              className={fieldClass}
              rows={5}
              maxLength={1500}
              placeholder="Write your opening and takeaway"
              value={current.script}
              onChange={(e) => change({ ...current, script: e.target.value })}
            />
          </label>
          <label className="text-sm font-semibold">
            How to film it
            <textarea
              className={fieldClass}
              rows={4}
              maxLength={1500}
              placeholder="One shot per line"
              value={current.shots.join("\n")}
              onChange={(e) =>
                change({ ...current, shots: e.target.value.split("\n") })
              }
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Caption language · {current.captionLanguage}
          </p>
          {(current.audience || current.experience) && (
            <div className="border-t pt-3 text-sm">
              {current.audience && (
                <p>
                  <strong>Audience</strong> · {current.audience}
                </p>
              )}
              {current.experience && (
                <p>
                  <strong>Experience</strong> · {current.experience}
                </p>
              )}
            </div>
          )}
          {current.why && (
            <details className="border-y py-3 text-sm">
              <summary className="cursor-pointer font-semibold">
                Why this idea?
              </summary>
              <p className="mt-2">{current.why}</p>
              {current.reference && (
                <p className="mt-2">
                  <a
                    href={current.reference.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold underline underline-offset-4"
                  >
                    {current.reference.source} · {current.reference.title}{" "}
                    <ExternalLink className="inline size-3" />
                  </a>
                  <br />
                  <ReferenceDate reference={current.reference} />
                </p>
              )}
            </details>
          )}

            <EditBrief value={directions} onChange={setDirections} />
          </TabsContent>
          <div hidden={isPreviewTool || tool === "script" || tool === "media" || (tool === "captions" && !ready.length)} className="p-4">
            {tool === "cut" && files.length > 0 && <section className="mb-4 grid gap-3" aria-label="Local timeline">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl">Timeline</h2>
                <span className="text-xs text-muted-foreground">Local preview</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {files.map((file, index) => (
                  <Button key={index} size="sm" variant={previewSource === String(index) || (!previewSource && index === 0) ? "default" : "outline"}
                    className="max-w-full" onClick={() => selectPreviewSource(String(index))}>
                    <Film /> <span className="truncate">{file.name}</span>
                  </Button>
                ))}
              </div>
              <label className="grid gap-1 text-sm">
                <span>Scrub preview · {formatTime(playhead.time)} / {formatTime(playhead.duration)}</span>
                <input type="range" min={0} max={playhead.duration || 0} step={0.1} value={playhead.time}
                  disabled={!playhead.duration} className="w-full accent-primary"
                  onChange={(event) => {
                    if (player.current) player.current.currentTime = Number(event.target.value);
                    setPlayhead({ ...playhead, time: Number(event.target.value) });
                  }} />
              </label>
            </section>}
            {ready.length ? <EditorWorkspace projectId={project.id} assets={ready} tool={tool} onCues={setCues} captionStyle={captionStyle} /> :
              <div className="grid justify-items-start gap-3 border bg-secondary p-4">
                <h2 className="font-semibold">{tool === "cut" ? "Start editing" : tool === "export" ? "Export" : tools.find((item) => item.id === tool)?.title}</h2>
                <p className="text-sm text-muted-foreground">To trim, caption or export, open Media and choose a cloud upload option. Add the video to the timeline once it’s ready.</p>
                <Button onClick={() => {
                  setTool("media");
                  requestAnimationFrame(() => document.getElementById("editor-media")?.scrollIntoView({ block: "nearest" }));
                }}>Open Media</Button>
              </div>}
          </div>
          </div>
        </div>
      </Tabs>
    </div>
  );
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function FootagePreview({ projectId, files, assets, selection, onSelect, player, onPlaybackChange, overlay }: {
  projectId: string;
  files: File[];
  assets: MediaAsset[];
  selection: string;
  onSelect: (value: string) => void;
  player: React.RefObject<HTMLVideoElement | null>;
  overlay: React.ReactNode;
  onPlaybackChange: (value: { time: number; duration: number }) => void;
}) {
  const local = selection.startsWith("cloud:") ? undefined : files[Number(selection) || 0];
  const asset = local ? undefined : assets.find((item) => "cloud:" + item.id === selection) ?? assets[0];
  const [media, setMedia] = useState<{ source: File | string; url: string } | null>(null);
  const [failed, setFailed] = useState<File | string>();
  const assetId = asset?.id;
  const source = local ?? assetId;
  useEffect(() => {
    if (local) {
      const url = URL.createObjectURL(local);
      void Promise.resolve().then(() => setMedia({ source: local, url }));
      return () => URL.revokeObjectURL(url);
    }
    if (!assetId) return;
    let active = true;
    void requestAssetPlayback(projectId, assetId).then(({ url }) => {
      if (active) setMedia({ source: assetId, url });
    }).catch(() => { if (active) setFailed(assetId); });
    return () => { active = false; };
  }, [assetId, local, projectId]);
  const url = media && media.source === source ? media.url : null;
  return <div className="grid gap-3">
    <div className="relative grid min-h-64 place-items-center bg-foreground text-card sm:min-h-96">
      {url && failed !== source ? <video ref={player} key={url} src={url} controls playsInline
        onTimeUpdate={(event) => {
          const { currentTime, duration } = event.currentTarget;
          onPlaybackChange({ time: currentTime, duration: Number.isFinite(duration) ? duration : 0 });
        }}
        onLoadedMetadata={(event) => {
          const { duration } = event.currentTarget;
          onPlaybackChange({ time: 0, duration: Number.isFinite(duration) ? duration : 0 });
        }} className="max-h-[62svh] w-full object-contain" onError={() => setFailed(source)} /> :
        <p role="status" className="p-4 text-sm">{failed && failed === source ? "This clip couldn’t be played. Try another clip or reopen the project." : "Loading preview…"}</p>}
      {url && failed !== source && overlay}
    </div>
    <label className="grid gap-1 text-sm">Preview source
      <select className="h-10 min-w-0 border bg-background px-2" value={local ? Number(selection) || 0 : "cloud:" + assetId} onChange={(event) => { onSelect(event.target.value); setFailed(undefined); }}>
        {files.map((file, index) => <option key={index} value={index}>{file.name} (local)</option>)}
        {assets.map((item) => <option key={item.id} value={"cloud:" + item.id}>{item.name}</option>)}
      </select>
    </label>
  </div>;
}
