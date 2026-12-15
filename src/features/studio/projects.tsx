"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Copy, FolderPlus, FolderX, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProjectMedia } from "./project-media";
import {
  createProjectFolder,
  createSavedProject,
  deleteProjectFolder,
  deleteSavedProject,
  duplicateSavedProject,
  listProjectFolders,
  listSavedProjects,
  ProjectRequestError,
  updateProjectFolder,
  updateSavedProject,
  type SavedFolder,
  type SavedProject,
} from "@/features/projects/project-client";

export type LocalDraft = {
  title: string;
  files: { name: string; size: number }[];
  updatedAt: number;
};

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="py-5 text-sm text-muted-foreground">{children}</p>;
}

export function Projects({
  draft,
  onContinue,
  onToday,
}: {
  draft: LocalDraft | null;
  onContinue: (projectId?: string) => void;
  onToday: () => void;
}) {
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [folders, setFolders] = useState<SavedFolder[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [projectResult, folderResult] = await Promise.all([
        listSavedProjects(undefined, search.trim() || undefined, showArchived ? "archived" : "draft"),
        listProjectFolders(),
      ]);
      setProjects(projectResult.projects);
      setCursor(projectResult.nextCursor);
      setFolders(folderResult.folders);
    } catch (reason) {
      setError(
        reason instanceof ProjectRequestError
          ? reason.message
          : "Saved projects could not be loaded.",
      );
    } finally {
      setBusy(false);
    }
  }, [search, showArchived]);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  const visible = projects.filter(
    (project) => project.status === (showArchived ? "archived" : "draft"),
  );
  async function run(action: () => Promise<unknown>) {
    setError("");
    setBusy(true);
    try {
      await action();
      await refresh();
    } catch (reason) {
      setError(
        reason instanceof ProjectRequestError
          ? reason.message
          : "The project change could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function searchProjects() {
    setBusy(true);
    setError("");
    try {
      const result = await listSavedProjects(undefined, search.trim(), showArchived ? "archived" : "draft");
      setProjects(result.projects);
      setCursor(result.nextCursor);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 md:mb-10">
        <div>
          <p className="kicker">Your work · private by default</p>
          <h1 className="mt-4 text-5xl md:text-7xl">Projects</h1>
          <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
            Save a brief and pick up where you left off on any device.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onToday}>Back to Today <ArrowRight /></Button>
          <Button disabled={busy} onClick={() => void run(async () => {
            const { project } = await createSavedProject({ title: "Untitled Reel" });
            onContinue(project.id);
          })}><Plus /> New project</Button>
        </div>
      </div>

      {error && <p className="mb-4 border border-primary bg-secondary p-3 text-sm" role="alert">{error}</p>}

      <div className="mb-4 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="project-search">Search projects</label>
        <Input id="project-search" className="h-11 max-w-sm" placeholder="Search by project title" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void searchProjects(); }} />
        <Button variant="outline" disabled={busy} onClick={() => void searchProjects()}>Search</Button>
        <Button variant="outline" aria-pressed={showArchived} onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Show drafts" : "Archived"}</Button>
      </div>

      {draft && (
        <section className="mb-6 border border-primary bg-secondary p-4" aria-label="Local session draft">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Unsaved local session</p>
          <h2 className="mt-1 text-xl">{draft.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{draft.files.length} source {draft.files.length === 1 ? "clip" : "clips"} · local to this browser session</p>
          <Button className="mt-3" onClick={() => onContinue()}>Continue editing <ArrowRight /></Button>
        </section>
      )}

      <section className="border border-foreground/20 bg-card px-5 md:px-7" aria-labelledby="drafts-title">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/15 py-4">
          <h2 id="drafts-title" className="text-xl">{showArchived ? "Archived projects" : "Saved drafts"}</h2>
          <span className="text-xs text-muted-foreground">{projects.length} loaded</span>
        </div>
        {busy && projects.length === 0 ? <p role="status" className="py-5 text-sm">Loading saved projects…</p> : visible.length ? visible.map((project) => (
          <article key={project.id} className="border-b border-foreground/15 py-5">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0">
              <p className="font-semibold">{project.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{project.brief ? "Reel brief saved" : "No brief yet"} · Updated {new Date(project.updatedAt).toLocaleDateString()}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => onContinue(project.id)}>Open <ArrowRight /></Button>
              {!showArchived && <Button variant="outline" title="Duplicate project" aria-label={`Duplicate ${project.title}`} onClick={() => void run(async () => { await duplicateSavedProject(project.id); })}><Copy /></Button>}
              <label className="sr-only" htmlFor={`folder-${project.id}`}>Move {project.title} to folder</label>
              <select id={`folder-${project.id}`} aria-label={`Move ${project.title} to folder`} className="min-h-11 max-w-40 border bg-background px-2 text-sm" value={project.folderId ?? ""} onChange={(event) => void run(() => updateSavedProject(project.id, `"${project.version}"`, { folderId: event.target.value || null }))}>
                <option value="">No folder</option>
                {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
              </select>
              <Button variant="outline" onClick={() => void run(() => updateSavedProject(project.id, `"${project.version}"`, { status: showArchived ? "draft" : "archived" }))}>{showArchived ? "Restore" : "Archive"}</Button>
              <Button variant="ghost" aria-label={`Delete ${project.title}`} onClick={() => void run(() => deleteSavedProject(project.id))}><Trash2 /></Button>
            </div>
            </div>
            <details className="mt-4 border-t pt-3">
              <summary className="cursor-pointer text-sm font-semibold">Manage media, storage and uploads</summary>
              <ProjectMedia projectId={project.id} />
            </details>
          </article>
        )) : <EmptyState>{showArchived ? "No archived projects." : "No saved projects yet. Save your first Reel brief from the Editor."}</EmptyState>}
        {cursor && <Button className="my-4" variant="outline" disabled={busy} onClick={() => void run(async () => { const next = await listSavedProjects(cursor, search.trim() || undefined, showArchived ? "archived" : "draft"); setProjects((current) => [...current, ...next.projects]); setCursor(next.nextCursor); })}>Load more</Button>}
      </section>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="border border-foreground/20 bg-card px-5 md:px-7" aria-labelledby="folders-title">
          <h2 id="folders-title" className="border-b border-foreground/15 py-4 text-xl">Folders</h2>
          <form className="flex gap-2 py-4" onSubmit={(event) => { event.preventDefault(); if (folderName.trim()) void run(async () => { await createProjectFolder(folderName.trim()); setFolderName(""); }); }}>
            <Input aria-label="New folder name" maxLength={120} value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="New folder" />
            <Button type="submit" disabled={busy || !folderName.trim()} aria-label="Create folder"><FolderPlus /></Button>
          </form>
          {folders.length ? folders.map((folder) => (
            <div key={folder.id} className="flex items-center justify-between gap-2 border-t py-3">
              <span className="text-sm">{folder.name} <span className="text-muted-foreground">· {folder.projectCount}</span></span>
              <div className="flex gap-1">
                <Button variant="ghost" aria-label={`Rename ${folder.name}`} onClick={() => { const name = window.prompt("New folder name", folder.name); if (name?.trim()) void run(() => updateProjectFolder(folder.id, { name: name.trim() })); }}><Pencil /></Button>
                <Button variant="ghost" aria-label={`Delete ${folder.name}`} onClick={() => void run(() => deleteProjectFolder(folder.id))}><FolderX /></Button>
              </div>
            </div>
          )) : <EmptyState>Folders you create will appear here.</EmptyState>}
        </section>
        <section className="border border-foreground/20 bg-card px-5 md:px-7" aria-labelledby="finished-title">
          <h2 id="finished-title" className="border-b border-foreground/15 py-4 text-xl">Media and processing</h2>
          <EmptyState>Upload, playback, and processing controls appear when a saved project has cloud media.</EmptyState>
        </section>
      </div>
      <section className="mt-6 bg-secondary p-5 md:p-7">
        <p className="kicker">Cloud media is opt-in</p>
        <h2 className="mt-4 text-2xl">Review storage and expiry before uploading.</h2>
        <p className="mt-3 text-sm">Source clips expire seven days after upload. Download media before the displayed expiry, or re-upload the source clips to continue editing.</p>
      </section>
    </div>
  );
}
