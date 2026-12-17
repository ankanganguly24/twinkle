"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Clapperboard, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listSavedProjects, type SavedProject } from "@/features/projects/project-client";

const displayDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

export function RecentProjects() {
  const [state, setState] = useState<SavedProject[] | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void listSavedProjects(undefined, undefined, "draft")
      .then(({ projects }) => { if (active) setState(projects.slice(0, 4)); })
      .catch(() => { if (active) setState("failed"); });
    return () => { active = false; };
  }, [attempt]);

  return <section aria-labelledby="recent-projects-title" className="min-w-0 border bg-card">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
      <h2 id="recent-projects-title" className="flex items-center gap-2 text-xl"><FolderOpen className="size-5 text-primary" aria-hidden /> Recent projects</h2>
      <Link href="/dashboard/projects/drafts" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold hover:underline">All drafts <ArrowRight className="size-4" aria-hidden /></Link>
    </header>
    {state === null ? <div role="status" className="grid gap-3 p-5"><span className="sr-only">Loading recent projects…</span><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
      : state === "failed" ? <div className="flex flex-wrap items-center gap-3 p-5">
        <p role="status" className="text-sm text-muted-foreground">Couldn’t load your recent projects.</p>
        <Button variant="outline" size="sm" onClick={() => { setState(null); setAttempt(value => value + 1); }}>Retry projects</Button>
      </div>
      : state.length === 0 ? <div className="p-5">
        <p className="text-sm text-muted-foreground">Your saved drafts will appear here.</p>
        <Link href="/dashboard/editor" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4">Start a project <ArrowRight className="size-4" aria-hidden /></Link>
      </div>
      : <ul className="divide-y">{state.map(project => <li key={project.id}>
        <Link href={`/dashboard/editor?project=${encodeURIComponent(project.id)}`} className="flex min-w-0 items-center gap-3 px-5 py-3 hover:bg-background">
          <span className="grid size-9 shrink-0 place-items-center bg-secondary"><Clapperboard className="size-4" aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{project.title}</span>
            <time className="text-xs text-muted-foreground" dateTime={new Date(project.updatedAt).toISOString()}>Edited {displayDate.format(project.updatedAt)}</time>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </li>)}</ul>}
  </section>;
}
