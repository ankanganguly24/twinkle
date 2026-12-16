"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Captions, Film, Smartphone, Upload } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toaster";
import { Button } from "@/components/ui/button";
import { createSavedProject, type SavedProject } from "@/features/projects/project-client";
import { Camera } from "./camera";
import { useDashboard } from "./dashboard-state";
import { PhoneUploadDialog, phoneUploadNeedsHostedSite } from "./phone-upload-dialog";
import type { ReelBrief } from "./reel-brief";

type ProjectMode = "captions" | "cut";
const modes = [
  { id: "captions", title: "Caption a video", description: "Add subtitles to a video you’ve filmed.", icon: Captions },
  { id: "cut", title: "Edit a video", description: "Put clips together, trim, and adjust sound.", icon: Film },
] satisfies { id: ProjectMode; title: string; description: string; icon: typeof Film }[];

export function ProjectIntake({ existing, preparedBrief, onBack, onUploaded, checking = false }: {
  existing?: SavedProject;
  preparedBrief?: ReelBrief;
  onBack: () => void;
  onUploaded?: () => void;
  checking?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [projectName, setProjectName] = useState<string>();
  const { files, setFiles, setProjectFiles } = useDashboard();
  const [mode, setMode] = useState<ProjectMode | null>(null);
  const [created, setCreated] = useState<SavedProject | null>(null);
  const [source, setSource] = useState<"local" | "phone" | null>(null);
  const [selected, setSelected] = useState<File[] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const activeRequest = useRef(false);
  const choice = mode ?? (existing || preparedBrief || files.length ? "cut" : null);
  const clips = selected ?? (existing ? [] : files);
  const phoneProject = existing ?? created;
  const filmingBrief = existing?.brief ?? preparedBrief;

  function chooseFiles(next: File[]) {
    if (!next.length) return;
    if (next.length > 6 || next.some((file) => !file.type.startsWith("video/") || !file.size)) {
      setError("Choose up to six non-empty video files.");
      return;
    }
    setSelected(next);
    setError("");
  }

  async function advance(next: "local" | "phone") {
    if (!choice || activeRequest.current || (next === "local" && !clips.length)) return;
    if (next === "phone" && !existing && phoneUploadNeedsHostedSite()) {
      setError("A phone can’t reach this local address. Open Twinkle’s hosted site to scan a QR code.");
      return;
    }
    activeRequest.current = true;
    setSource(next);
    setError("");
    let keepPending = false;
    try {
      let project = existing ?? created;
      if (!project) {
        const title = projectName?.trim() || preparedBrief?.title ||
          clips[0]?.name.replace(/\.[^.]+$/, "").slice(0, 120).trim() ||
          (choice === "captions" ? "Caption project" : "Untitled video");
        project = (await createSavedProject({
          title,
          brief: preparedBrief ? { ...preparedBrief, title } : undefined,
        })).project;
        toast({ variant: "success", message: "Project created." });
      }
      setCreated(project);
      if (next === "phone") {
        keepPending = true;
      } else {
        setProjectFiles(project.id, clips);
        if (!existing) setFiles([]);
        if (!existing) {
          keepPending = true;
          router.push(editorHref(project.id, choice));
        }
      }
    } catch (reason) {
      toast({ variant: "error", message: reason instanceof Error ? reason.message : "Couldn’t create your project. Try again." });
    } finally {
      if (!keepPending || next === "phone") activeRequest.current = false;
      if (!keepPending) setSource(null);
    }
  }

  const completePhone = useCallback(() => {
    setSource(null);
    if (existing) onUploaded?.();
    else if (created && choice) router.push(editorHref(created.id, choice));
  }, [choice, created, existing, onUploaded, router]);

  return (
    <section className="mx-auto max-w-3xl">
      <Button variant="ghost" onClick={() => mode && !existing ? setMode(null) : onBack()} disabled={!!source}>
        <ArrowLeft /> {mode && !existing ? "Project types" : "Projects"}
      </Button>
      {!choice ? <>
        <h1 className="mt-5 text-3xl">What do you want to make?</h1>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {modes.map(({ id, title, description, icon: Icon }) => (
            <button key={id} type="button" className="grid gap-3 border bg-card p-6 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setMode(id)}>
              <Icon className="size-6 text-primary" />
              <span className="flex items-center justify-between gap-3 font-semibold">{title}<ArrowRight className="size-4" /></span>
              <span className="text-sm text-muted-foreground">{description}</span>
            </button>
          ))}
        </div>
      </> : <>
        <h1 className="mt-5 break-words text-3xl">{existing?.title ?? preparedBrief?.title ?? modes.find((item) => item.id === choice)?.title}</h1>
        <div className="mt-5 grid gap-4 border bg-card p-4 sm:p-6">
          {!existing && !created && <label className="grid gap-2 text-sm font-semibold">Project name
            <Input
              maxLength={120}
              disabled={!!source}
              placeholder="Give this project a name"
              value={projectName ?? preparedBrief?.title ?? clips[0]?.name.replace(/\.[^.]+$/, "").slice(0, 120) ?? ""}
              onChange={(event) => setProjectName(event.target.value)}
            />
          </label>}
          <button type="button" disabled={!!source} onClick={() => input.current?.click()}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); if (!source) chooseFiles(Array.from(event.dataTransfer.files)); }}
            className={`grid min-h-48 place-content-center justify-items-center gap-2 border border-dashed p-5 text-center hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring ${dragging ? "bg-secondary" : "bg-background"}`}>
            <Upload className="mb-1 size-7 text-primary" />
            <span className="font-semibold">{clips.length ? "Choose different footage" : "Drop a video or browse files"}</span>
            <span className="text-sm text-muted-foreground">Up to six local clips. Files stay on this device.</span>
          </button>
          <input ref={input} type="file" accept="video/*" multiple hidden onChange={(event) => {
            chooseFiles(Array.from(event.currentTarget.files ?? []));
            event.currentTarget.value = "";
          }} />
          {!!clips.length && <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <p className="min-w-0 break-all text-sm">{clips.length === 1 ? clips[0].name : `${clips.length} clips selected`}</p>
            <Button disabled={!!source} onClick={() => void advance("local")}>{source === "local" ? "Opening…" : "Continue to editor"} <ArrowRight /></Button>
          </div>}
          {filmingBrief?.script && <details className="border-b pb-3 text-sm">
            <summary className="cursor-pointer font-semibold">View your script before recording</summary>
            <p className="mt-2 whitespace-pre-wrap">{filmingBrief.script}</p>
          </details>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!!source} onClick={() => void advance("phone")}><Smartphone /> {source === "phone" && !(existing || created) ? "Preparing…" : "Upload from phone"}</Button>
            <Camera label="Record a take" disabled={!!source} onCapture={(file) => chooseFiles([file])} />
          </div>
          {checking && <p role="status" className="text-sm">Checking your cloud video. The editor opens when it’s ready.</p>}
          {error && <p role="alert" className="text-sm">{error}</p>}
        </div>
      </>}
      {source === "phone" && phoneProject && <PhoneUploadDialog
        projectId={phoneProject.id}
        onClose={() => setSource(null)}
        onUploaded={completePhone}
      />}
    </section>
  );
}

function editorHref(id: string, mode: ProjectMode) {
  return "/dashboard/editor?" + new URLSearchParams({ project: id, tool: mode === "captions" ? "captions" : "cut" });
}
