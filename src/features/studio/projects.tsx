"use client";

import { ArrowRight, Download, Film, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export type LocalDraft = {
  title: string;
  files: { name: string; size: number }[];
  updatedAt: number;
};

type ProjectStatus = "draft" | "processing" | "failed" | "finished";
type ProjectRowModel = {
  id: string;
  title: string;
  status: ProjectStatus;
  detail: string;
  downloadUrl?: string;
  downloadDate?: string;
  published?: boolean;
};

function ProjectRow({
  project,
  onContinue,
  onRetry,
  onPublished,
}: {
  project: ProjectRowModel;
  onContinue: () => void;
  onRetry: () => void;
  onPublished: () => void;
}) {
  return (
    <article className="flex flex-col gap-4 border-b border-foreground/15 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center bg-secondary">
          <Film className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{project.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{project.detail}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {project.status === "draft" && (
          <Button onClick={onContinue}>Continue <ArrowRight /></Button>
        )}
        {project.status === "processing" && (
          <span className="self-center font-ui text-sm">Processing · keep this tab open</span>
        )}
        {project.status === "failed" && (
          <Button variant="outline" onClick={onRetry}><RotateCcw /> Retry</Button>
        )}
        {project.status === "finished" && project.downloadUrl && (
          <>
            <Button asChild variant="outline">
              <a href={project.downloadUrl} download>
                <Download /> Download
                {project.downloadDate && <span className="sr-only"> before {project.downloadDate}</span>}
              </a>
            </Button>
            {!project.published && (
              <Button variant="outline" onClick={onPublished}>Mark as published</Button>
            )}
            {project.published && <span className="self-center font-ui text-sm">Published</span>}
          </>
        )}
      </div>
    </article>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="py-5 text-sm text-muted-foreground">{children}</p>;
}

export function Projects({
  draft,
  onContinue,
  onToday,
  onPublished,
}: {
  draft: LocalDraft | null;
  onContinue: () => void;
  onToday: () => void;
  onPublished: () => void;
}) {
  const draftRow: ProjectRowModel | null = draft
    ? {
        id: "current-local-draft",
        title: draft.title,
        status: "draft",
        detail: `${draft.files.length} source ${draft.files.length === 1 ? "clip" : "clips"} · local to this browser session`,
      }
    : null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 md:mb-10">
        <div>
          <p className="kicker">Your work · private by default</p>
          <h1 className="mt-4 text-5xl md:text-7xl">Projects</h1>
          <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
            Keep drafts, processing edits, and finished videos in one place.
          </p>
        </div>
        <Button variant="outline" onClick={onToday}>Back to Today <ArrowRight /></Button>
      </div>

      <section className="border border-foreground/20 bg-card px-5 md:px-7" aria-labelledby="drafts-title">
        <h2 id="drafts-title" className="border-b border-foreground/15 py-4 text-xl">Drafts</h2>
        {draftRow ? (
          <ProjectRow
            project={draftRow}
            onContinue={onContinue}
            onRetry={onContinue}
            onPublished={onPublished}
          />
        ) : (
          <EmptyState>No drafts yet. Record a take or upload footage from Today to start one.</EmptyState>
        )}
      </section>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="border border-foreground/20 bg-card px-5 md:px-7" aria-labelledby="processing-title">
          <h2 id="processing-title" className="border-b border-foreground/15 py-4 text-xl">Processing</h2>
          <EmptyState>
            Nothing is processing. Automatic editing is still being built; your original clips stay on your device.
          </EmptyState>
        </section>
        <section className="border border-foreground/20 bg-card px-5 md:px-7" aria-labelledby="finished-title">
          <h2 id="finished-title" className="border-b border-foreground/15 py-4 text-xl">Finished videos</h2>
          <EmptyState>
            Finished MP4s will appear here with a Download action and a 7-day download date. You can mark a video as published to keep it in your posting history.
          </EmptyState>
        </section>
      </div>

      <section className="mt-6 bg-secondary p-5 md:p-7" aria-labelledby="cloud-storage-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="kicker">Nothing is uploaded right now</p>
            <h2 id="cloud-storage-title" className="mt-4 text-2xl md:text-3xl">Cloud storage is opt-in.</h2>
          </div>
          <span className="border border-foreground/30 bg-background px-3 py-2 font-ui text-xs font-semibold">Local session only</span>
        </div>
        <p className="mt-4 max-w-3xl text-sm">
          Recordings and uploads stay in this browser page. Twinkle will ask before cloud editing or saving. Project titles and posting history stay visible even after cloud media expires.
        </p>
        <details className="mt-5 border-t border-foreground/20 pt-4">
          <summary className="cursor-pointer font-ui text-sm font-semibold">Cloud storage and expiry policy</summary>
          <div className="mt-4 grid gap-4 text-sm">
            <p>
              If you choose cloud editing or saving, the project will show its source and download dates. Source clips expire in 2 days. Download your video before its download date, or re-upload the source clips to edit again.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <p className="border border-foreground/15 bg-card p-3"><b>Talking-video project</b><br />500 MB source media · up to 3 minutes raw footage</p>
              <p className="border border-foreground/15 bg-card p-3"><b>Free account</b><br />1 GB active project media · keep for 7 days after the last edit</p>
              <p className="border border-foreground/15 bg-card p-3"><b>Creator account</b><br />5 GB active project media · keep for 30 days after the last edit</p>
              <p className="border border-foreground/15 bg-card p-3"><b>Finished exports</b><br />MP4 download available for 7 days; expiry date shown beside Download</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Starting limits to test with phone footage. A 3-minute source at 20 Mbps is about 450 MB; a 60-second export at 8 Mbps is about 60 MB. For 1,000 creators averaging 500 MB retained media, budget about 500 GB plus temporary renders and retries. Daily vlogs can be tested later at up to 10 clips and 2 GB per project. Media would use private object storage; project status and expiry dates would use Firestore.
            </p>
          </div>
        </details>
      </section>
    </div>
  );
}
