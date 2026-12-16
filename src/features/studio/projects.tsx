"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Copy, Film, Folder, FolderX, Info, Pencil, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toaster";
import { useDashboard } from "./dashboard-state";
import { ProjectPreview } from "./project-preview";
import { Input } from "@/components/ui/input";
import { ProjectIntake } from "./project-intake";
import { ProjectMedia } from "./project-media";
import {
  createProjectFolder,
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
  view,
  draft,
  onContinue,
  onToday,
}: {
  view: "drafts" | "media" | "archived";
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
  const showArchived = view === "archived";
  const toast = useToast();
  const { projectFiles, setProjectFiles } = useDashboard();
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [manageMediaId, setManageMediaId] = useState<string | null>(null);
  const [openMediaId, setOpenMediaId] = useState<string | null>(null);
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [folderSearchOpen, setFolderSearchOpen] = useState(false);
  const [folderSearch, setFolderSearch] = useState("");
  const [showFolderForm, setShowFolderForm] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [projectResult, folderResult] = await Promise.all([
        listSavedProjects(undefined, search.trim() || undefined, showArchived ? "archived" : "draft"),
        view === "drafts" ? listProjectFolders() : Promise.resolve({ folders: [] }),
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
  }, [search, showArchived, view]);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  const visible = projects.filter(
    (project) => project.status === (showArchived ? "archived" : "draft"),
  );
  const visibleFolders = folders.filter((folder) =>
    folder.name.toLowerCase().includes(folderSearch.trim().toLowerCase()),
  );
  async function run(action: () => Promise<unknown>, success?: string) {
    setError("");
    setBusy(true);
    try {
      await action();
      if (success) toast({ variant: "success", message: success });
      await refresh();
      return true;
    } catch (reason) {
      toast({ variant: "error", message: reason instanceof ProjectRequestError
        ? reason.message
        : "The project change could not be saved." });
      if (reason instanceof ProjectRequestError && reason.status === 412) await refresh();
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function searchProjects() {
    setBusy(true);
    setError("");
    try {
      const result = await listSavedProjects(undefined, search.trim() || undefined, showArchived ? "archived" : "draft");
      setProjects(result.projects);
      setCursor(result.nextCursor);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  const [creating, setCreating] = useState(false);
  if (creating && view === "drafts") return <ProjectIntake onBack={() => { setCreating(false); void refresh(); }} />;

  const deleteTarget = visible.find((project) => project.id === deleteTargetId);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-6">
        <div>{view !== "media" && <p className="font-ui text-xs font-bold uppercase tracking-[.16em] text-foreground/55">Your workspace</p>}<h1 className="mt-2 text-4xl font-semibold">{view === "drafts" ? "Projects" : showArchived ? "Archived projects" : "Media and processing"}</h1></div>
        <div className="flex gap-2">
          {view === "drafts" && <Button variant="outline" onClick={onToday}>Back to Today <ArrowRight /></Button>}
          {view === "drafts" && <Button disabled={busy} onClick={() => setCreating(true)}><Plus /> New project</Button>}
          {view === "media" && <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Cloud media and expiry information"><Info /></Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cloud media and expiry</DialogTitle>
                <DialogDescription>Cloud storage is opt-in. Source clips expire seven days after upload. Download clips before the displayed expiry to keep a copy.</DialogDescription>
              </DialogHeader>
            </DialogContent>
          </Dialog>}
        </div>
      </div>

      {error && <p className="mb-4 border border-primary bg-secondary p-3 text-sm" role="alert">{error}</p>}

      <div className="mb-4 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="project-search">Search projects</label>
        <Input id="project-search" className="h-11 max-w-sm" placeholder="Search by project title" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void searchProjects(); }} />
        <Button variant="outline" disabled={busy} onClick={() => void searchProjects()}>Search</Button>
      </div>

      {view === "drafts" && draft && (
        <section className="mb-6 border border-primary bg-secondary p-4" aria-label="Local session draft">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Unsaved local session</p>
          <h2 className="mt-1 text-xl">{draft.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{draft.files.length} source {draft.files.length === 1 ? "clip" : "clips"} · local to this browser session</p>
          <Button className="mt-3" onClick={() => onContinue()}>Continue editing <ArrowRight /></Button>
        </section>
      )}

      <div className="mt-6 grid gap-6">
      {view !== "media" && <section className="border bg-card" aria-label={showArchived ? "Archived projects" : "Saved drafts"}>
        {busy && !visible.length ? <p role="status" className="p-5 text-sm">Loading projects…</p> : visible.length ? (
          <div className="overflow-x-auto">
            <table className="block w-full text-left text-sm md:table md:table-fixed">
              <thead className="sr-only border-b bg-background text-muted-foreground md:not-sr-only md:table-header-group">
                <tr>
                  <th scope="col" className="p-3 font-medium sm:p-4">Project</th>
                  <th scope="col" className="hidden w-28 p-3 font-medium lg:table-cell">Updated</th>
                  <th scope="col" className="w-32 p-3 font-medium sm:w-64 sm:p-4 lg:w-76">Actions</th>
                </tr>
              </thead>
              <tbody className="grid divide-y md:table-row-group">
                {visible.map((project) => <tr key={project.id} className="grid gap-3 p-4 md:table-row md:p-0">
                  <td className="block min-w-0 align-middle md:table-cell md:p-4">
                    <div className="flex min-w-0 items-center gap-3 md:flex-col md:items-start lg:flex-row lg:items-center">
                      <div className="w-24 shrink-0 sm:w-36 md:w-32 xl:w-40">
                        <ProjectPreview key={project.id + ":" + (project.mediaCount ?? 0)} projectId={project.id} title={project.title} localFile={projectFiles[project.id]?.[0]} mediaCount={project.mediaCount ?? 0} />
                      </div>
                      <div className="min-w-0">
                        {showArchived ? <p className="break-words font-semibold">{project.title}</p> :
                          <ProjectTitle title={project.title} disabled={busy} onRename={(title) => run(
                            () => updateSavedProject(project.id, `"${project.version}"`, { title }), "Project renamed.",
                          )} />}
                        <p className="mt-1 text-xs text-muted-foreground">{(project.hasBrief ?? !!project.brief) ? "Reel brief saved" : "No brief yet"}</p>
                        <p className="mt-1 text-xs text-muted-foreground lg:hidden">{new Date(project.updatedAt).toLocaleDateString()}</p>
                      </div>
                    </div>
                  </td>
                  <td className="hidden p-3 text-muted-foreground lg:table-cell">{new Date(project.updatedAt).toLocaleDateString()}</td>
                  <td className="block min-w-0 align-middle md:table-cell md:p-4">
                    <div className="flex flex-wrap items-center gap-2 border-t pt-3 md:border-0 md:pt-0">
                      {showArchived ? <>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(
                          () => updateSavedProject(project.id, `"${project.version}"`, { status: "draft" }), "Project restored.",
                        )}>Restore</Button>
                        <Button size="sm" variant="destructive" disabled={busy} aria-label={`Delete permanently: ${project.title}`} onClick={() => setDeleteTargetId(project.id)}>Delete<span className="hidden sm:inline"> permanently</span></Button>
                        {!!project.mediaCount && <Button size="sm" variant="ghost" aria-expanded={manageMediaId === project.id} onClick={() => setManageMediaId((id) => id === project.id ? null : project.id)}>Manage files</Button>}
                      </> : <>
                        <Button size="sm" variant="outline" onClick={() => onContinue(project.id)}>Open</Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(
                          () => updateSavedProject(project.id, `"${project.version}"`, { status: "archived" }), "Project archived.",
                        )}>Archive</Button>
                        <Button size="icon-sm" variant="ghost" disabled={busy} title="Duplicate project" aria-label={`Duplicate ${project.title}`} onClick={() => void run(() => duplicateSavedProject(project.id), "Project duplicated.")}><Copy /></Button>
                      </>}
                    </div>
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>
        ) : <div className="px-5"><EmptyState>{search.trim() ? "No projects match this search." : showArchived ? "No archived projects." : "No saved projects yet. Choose New project to get started."}</EmptyState></div>}

      </section>}

      {showArchived && manageMediaId && visible.some((project) => project.id === manageMediaId) && (
        <section className="border bg-card p-4" aria-label="Archived project files">
          <h2 className="mb-3 text-xl">Files for {visible.find((project) => project.id === manageMediaId)?.title}</h2>
          <ProjectMedia key={manageMediaId} projectId={manageMediaId} />
        </section>
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !busy) setDeleteTargetId(null); }}>
        {deleteTarget && <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete project permanently?</DialogTitle>
            <DialogDescription>{deleteTarget.title} will be removed from Projects. This can’t be undone.</DialogDescription>
          </DialogHeader>
          {!!deleteTarget.mediaCount && <p className="text-sm text-muted-foreground">Remove the saved files under Manage files first. Then retry deletion.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setDeleteTargetId(null)}>Cancel</Button>
            <Button variant="destructive" disabled={busy} onClick={() => void run(async () => {
              await deleteSavedProject(deleteTarget.id);
              setProjectFiles(deleteTarget.id, []);
              setDeleteTargetId(null);
            }, "Project permanently deleted.")}>Delete permanently</Button>
          </div>
        </DialogContent>}
      </Dialog>

      <div className="contents">
        {view === "drafts" && <section className="border border-foreground/20 bg-card px-4" aria-labelledby="folders-title">
          <div className="flex min-h-14 items-center justify-between gap-2 border-b border-foreground/15 py-2">
            <button
              id="folders-title"
              type="button"
              className="flex min-h-10 items-center gap-2 text-left text-xl font-semibold"
              aria-expanded={foldersExpanded}
              aria-controls="project-folder-list"
              onClick={() => setFoldersExpanded((expanded) => !expanded)}
            >
              {foldersExpanded ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
              Folders
            </button>
            <div className="flex items-center gap-1">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Folder information"><Info /></Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>About project folders</DialogTitle>
                    <DialogDescription>Folders help you group saved projects so they’re easier to find.</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-3 text-sm">
                    <p>This list shows your existing folders. You can search, create or rename folders here.</p>
                    <p>Deleting a folder removes the grouping. Its projects stay saved without a folder.</p>
                  </div>
                </DialogContent>
              </Dialog>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={folderSearchOpen ? "Close folder search" : "Search folders"}
                aria-pressed={folderSearchOpen}
                onClick={() => {
                  setFolderSearchOpen((open) => !open);
                  setFolderSearch("");
                }}
              ><Search /></Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={showFolderForm ? "Close new folder form" : "Create folder"}
                aria-expanded={showFolderForm}
                onClick={() => setShowFolderForm((open) => !open)}
              ><Plus /></Button>
            </div>
          </div>
          <div id="project-folder-list" hidden={!foldersExpanded}>
            {folderSearchOpen && <Input className="mt-3" aria-label="Search folders" placeholder="Search folders" value={folderSearch} onChange={(event) => setFolderSearch(event.target.value)} />}
            {showFolderForm && <form className="flex gap-2 py-3" onSubmit={(event) => { event.preventDefault(); if (folderName.trim()) void run(async () => { await createProjectFolder(folderName.trim()); setFolderName(""); setShowFolderForm(false); }); }}>
              <Input aria-label="New folder name" maxLength={120} value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="New folder" />
              <Button type="submit" disabled={busy || !folderName.trim()} aria-label="Save new folder"><Plus /></Button>
            </form>}
            {visibleFolders.length ? visibleFolders.map((folder) => (
              <div key={folder.id} className="flex items-center justify-between gap-2 border-b border-foreground/15 py-2">
                <span className="flex min-w-0 items-center gap-2 text-sm"><Folder aria-hidden className="size-4 shrink-0 text-muted-foreground" /><span className="truncate">{folder.name}</span><span className="text-muted-foreground">· {folder.projectCount}</span></span>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon-sm" aria-label={`Rename ${folder.name}`} onClick={() => { const name = window.prompt("New folder name", folder.name); if (name?.trim()) void run(() => updateProjectFolder(folder.id, { name: name.trim() })); }}><Pencil /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${folder.name}`} title="Projects remain saved when a folder is deleted" onClick={() => void run(() => deleteProjectFolder(folder.id))}><FolderX /></Button>
                </div>
              </div>
            )) : <EmptyState>{folderSearch.trim() ? "No folders match that search." : "Folders you create will appear here."}</EmptyState>}
          </div>
        </section>
        }
        {view === "media" && <section className="border bg-card" aria-label="Project media">
          {busy && !visible.length ? <p role="status" className="p-4 text-sm">Loading projects…</p> :
            visible.length ? <ul className="divide-y">
              {visible.map((project) => {
                const open = openMediaId === project.id;
                const contentId = `project-media-${project.id}`;
                return <li key={project.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={contentId}
                    onClick={() => setOpenMediaId(open ? null : project.id)}
                    className="flex min-h-16 w-full items-center gap-3 p-4 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <Film className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 break-words text-sm font-semibold">{project.title}</span>
                    <span className="shrink-0 text-xs font-medium text-muted-foreground">{open ? "Hide files" : "Manage files"}</span>
                    {open ? <ChevronDown className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0" aria-hidden />}
                  </button>
                  <div id={contentId} hidden={!open} className="px-4 pb-4 sm:px-6">
                    {open && <ProjectMedia projectId={project.id} compact />}
                  </div>
                </li>;
              })}
            </ul> : <div className="px-4"><EmptyState>{search.trim() ? "No projects match this search." : "No saved projects yet. Create a project in Saved drafts."}</EmptyState></div>}
        </section>}
      </div>
      {cursor && <Button className="mt-4 justify-self-start" variant="outline" disabled={busy} onClick={() => void (async () => {
          setBusy(true);
          try {
            const next = await listSavedProjects(cursor, search.trim() || undefined, showArchived ? "archived" : "draft");
            setProjects((current) => [...current, ...next.projects]);
            setCursor(next.nextCursor);
          } catch {
            toast({ variant: "error", message: "Couldn’t load more projects." });
          } finally {
            setBusy(false);
          }
        })()}>Load more</Button>}
      </div>
    </div>
  );
}

function ProjectTitle({ title, disabled, onRename }: {
  title: string;
  disabled: boolean;
  onRename: (title: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [savingName, setSavingName] = useState<string | null>(null);
  const restoreFocus = useRef(false);

  async function save() {
    const next = draft?.trim();
    setDraft(null);
    if (!next || next === title) return;
    setSavingName(next);
    try {
      await onRename(next);
    } finally {
      setSavingName(null);
    }
  }

  if (draft !== null) {
    return (
      <Input
        ref={(input) => {
          if (input && document.activeElement !== input) input.focus();
        }}
        aria-label="Project name"
        maxLength={120}
        className="h-8 px-1.5 text-sm font-semibold"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            restoreFocus.current = true;
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            restoreFocus.current = true;
            setDraft(null);
          }
        }}
      />
    );
  }

  return (
    <button
      ref={(button) => {
        if (button && !button.disabled && restoreFocus.current) {
          restoreFocus.current = false;
          button.focus();
        }
      }}
      type="button"
      aria-label={`Edit project name: ${title}`}
      aria-busy={savingName !== null}
      title="Click to edit the project name"
      disabled={disabled || savingName !== null}
      className="group inline-flex max-w-full items-start gap-1.5 text-left font-semibold hover:text-primary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait"
      onClick={() => setDraft(title)}
    >
      <span className="min-w-0 break-words group-hover:underline group-focus-visible:underline">{savingName ?? title}</span>
      <Pencil className="mt-0.5 size-3.5 shrink-0 text-muted-foreground opacity-70 group-hover:opacity-100 group-focus-visible:opacity-100 sm:opacity-0" aria-hidden />
    </button>
  );
}
