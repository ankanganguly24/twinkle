"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, ExternalLink, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toaster";
import { getSavedProject, createSavedProject, updateSavedProject } from "@/features/projects/project-client";
import type { Profile } from "@/features/account/profile";
import { useDashboard } from "./dashboard-state";
import { Preview } from "./preview";
import { addCreatorContext, type ReelBrief } from "./reel-brief";
import { ReferenceDate } from "./discovery";
import { ProjectMedia } from "./project-media";
import { EditorWorkspace } from "./editor-workspace";

export function EditorPage({ profile }: { profile: Profile }) {
  const router = useRouter();
  const toast = useToast();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectEtag, setProjectEtag] = useState<string | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const {
    brief,
    updateBrief,
    draft,
    directions,
    setDirections,
    files,
    setFiles,
  } = useDashboard();
  const current =
    brief ??
    addCreatorContext(
      {
        title: "Untitled Reel",
        script: "",
        shots: [""],
        why: "",
      },
      profile,
    );

  useEffect(() => {
    const id = sessionStorage.getItem("twinkle.projectId");
    if (!id) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      sessionStorage.removeItem("twinkle.projectId");
      setProjectId(id);
      setLoadingProject(true);
    });
    void getSavedProject(id).then(({ project, etag }) => {
      if (!active) return;
      setProjectEtag(etag);
      if (project.brief) {
        updateBrief(project.brief);
        setDirections(project.brief.directions ?? "");
      }
    }).catch(() => {
      if (active) toast({ variant: "error", message: "This project could not be opened." });
    }).finally(() => { if (active) setLoadingProject(false); });
    return () => { active = false; };
  }, [setDirections, toast, updateBrief]);

  const saveProject = useCallback(async () => {
    setSavingProject(true);
    try {
      const brief = { ...current, directions };
      if (projectId && projectEtag) {
        const updated = await updateSavedProject(projectId, projectEtag, { title: current.title, brief });
        setProjectEtag(updated.etag);
      } else {
        const created = await createSavedProject({ title: current.title, brief });
        setProjectId(created.project.id);
        setProjectEtag(created.etag);
      }
      toast({ variant: "success", message: "Project saved. Reopen it from Projects on any device." });
    } catch {
      toast({ variant: "error", message: "Project could not be saved. Your current edits are still here." });
    } finally {
      setSavingProject(false);
    }
  }, [current, directions, projectEtag, projectId, toast]);
  function change(next: ReelBrief) {
    updateBrief(next);
  }
  const fieldClass = "mt-2 w-full border bg-background p-3 text-sm";
  return (
    <div className="mx-auto max-w-6xl">
      <p className="kicker">Local editing desk</p>
      <h1 className="mt-3 text-4xl">Make this video yours.</h1>
      <p className="mb-6 mt-3 max-w-2xl text-muted-foreground">
        Edit your script and shot directions before recording. Footage stays in
        this browser session unless you choose a public upload.
      </p>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button onClick={() => void saveProject()} disabled={savingProject || loadingProject}>
          <Save /> {savingProject ? "Saving…" : projectId ? "Save project" : "Save brief as project"}
        </Button>
        {projectId && <span className="text-sm text-muted-foreground">Saved project · changes stay on this device until saved</span>}
        {loadingProject && <span role="status" className="text-sm">Opening saved project…</span>}
      </div>
      {projectId ? <section className="mb-6 border bg-card p-5 md:p-6" aria-labelledby="project-media-title"><h2 id="project-media-title" className="text-xl">Project files and storage</h2><ProjectMedia projectId={projectId} /><EditorWorkspace projectId={projectId} /></section> : <p className="mb-6 text-sm text-muted-foreground">Save this brief as a project to enable cloud media, project organization and cross-device access.</p>}
      {draft && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border bg-card p-4">
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Session draft
            </p>
            <p className="font-semibold">{draft.title}</p>
          </div>
          <Button
            variant="outline"
            onClick={() => router.push("/dashboard/projects")}
          >
            View in Projects
          </Button>
        </div>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section
          className="grid gap-4 border bg-card p-5 md:p-6"
          aria-labelledby="script-title"
        >
          <h2 id="script-title" className="text-2xl">
            Reel script
          </h2>
          <label className="text-sm font-semibold">
            Video title
            <Input
              className="mt-2 h-11"
              maxLength={160}
              value={current.title}
              onChange={(e) => change({ ...current, title: e.target.value })}
            />
          </label>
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
        </section>
        <section className="grid gap-4">
          <h2 className="text-2xl">Camera and clips</h2>
          <Preview
            onFindIdea={() => router.push("/dashboard/ideas")}
            incomingFiles={files}
            onIncomingFilesConsumed={() => {}}
            onClipsChange={() => {}}
            directions={directions}
            onDirectionsChange={setDirections}
            onFilesChange={setFiles}
          />
          <p className="text-xs text-muted-foreground">
            Clips stay local by default. Automatic editing is in development.
          </p>
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => router.push("/dashboard/projects")}
          >
            Open Projects <ArrowRight />
          </Button>
        </section>
      </div>
    </div>
  );
}
