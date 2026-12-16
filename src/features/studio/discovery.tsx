"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Profile } from "@/features/account/profile";
import { useDashboard } from "./dashboard-state";
import { addCreatorContext } from "./reel-brief";
import { references, searchReferences, type Reference } from "./references";

export function ReferenceDate({
  reference,
}: {
  reference: Pick<Reference, "date" | "dateLabel">;
}) {
  return (
    <span>
      {reference.dateLabel} {reference.date}
    </span>
  );
}

export function Discovery({
  profile,
  referenceId,
}: {
  profile: Profile;
  referenceId?: string;
}) {
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState("");
  const router = useRouter();
  const { prepareBrief } = useDashboard();
  const selected = references.find((item) => item.id === referenceId);
  if (referenceId) {
    if (!selected)
      return (
        <div className="border bg-card p-6">
          <h1 className="text-3xl">Reference not found</h1>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/dashboard/ideas">Back to ideas</Link>
          </Button>
        </div>
      );
    return (
      <div className="mx-auto max-w-3xl">
        <Link
          href="/dashboard/ideas"
          className="text-sm font-semibold underline underline-offset-4"
        >
          Back to ideas
        </Link>
        <p className="kicker mt-6">Reel brief</p>
        <h1 className="mt-3 break-words text-4xl">{selected.title}</h1>
        <section className="mt-6 grid gap-6 border bg-card p-5 md:p-8">
          <div>
            <h2 className="text-xl">What to say</h2>
            <p className="mt-2 leading-relaxed">{selected.script}</p>
          </div>
          <div>
            <h2 className="text-xl">How to film it</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              {selected.shots.map((shot) => (
                <li key={shot}>{shot}</li>
              ))}
            </ol>
          </div>
          <details className="border-y py-3">
            <summary className="cursor-pointer font-semibold">
              Why this idea?
            </summary>
            <p className="mt-3 text-sm">{selected.takeaway}</p>
            <p className="mt-2 text-sm">
              <a
                className="font-semibold underline underline-offset-4"
                href={selected.url}
                target="_blank"
                rel="noreferrer"
              >
                {selected.source} · {selected.title}{" "}
                <ExternalLink className="inline size-3" />
              </a>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              <ReferenceDate reference={selected} />
            </p>
          </details>
          <div>
            <Button
              onClick={() => {
                prepareBrief(
                  addCreatorContext(
                    {
                      title: selected.title,
                      script: selected.script,
                      shots: selected.shots,
                      why: selected.takeaway,
                      reference: {
                        id: selected.id,
                        title: selected.title,
                        source: selected.source,
                        url: selected.url,
                        date: selected.date,
                        dateLabel: selected.dateLabel,
                        takeaway: selected.takeaway,
                      },
                    },
                    profile,
                  ),
                  profile.format === "Silent vlog" ? "quiet" : "spoken",
                );
                router.push("/dashboard/editor?brief=1");
              }}
            >
              Make this video <ArrowRight />
            </Button>
          </div>
        </section>
      </div>
    );
  }
  const results = searchReferences(query, profile.niche);
  return (
    <div className="mx-auto max-w-5xl">
      <p className="kicker">{profile.niche} creator</p>
      <h1 className="mt-3 text-4xl">Ideas &amp; inspirations</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Search the reviewed reference library for a topic to make your own.
      </p>
      <form
        className="mt-6 flex flex-col gap-3 border bg-card p-4 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(keyword.trim());
        }}
      >
        <label className="flex-1 text-sm font-semibold">
          Keyword
          <Input
            className="mt-2 h-11"
            value={keyword}
            maxLength={120}
            placeholder="Try gym, travel or study"
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
        <Button type="submit" className="self-end">
          <Search /> Search references
        </Button>
      </form>
      <p className="mt-5 text-sm text-muted-foreground" role="status">
        {query ? `Results for “${query}”` : `${profile.niche} references`} ·{" "}
        {results.length} found
      </p>
      {results.length ? (
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {results.map((item) => (
            <article
              key={item.id}
              className="grid content-start gap-3 border bg-card p-5"
            >
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                {item.source} · <ReferenceDate reference={item} />
              </p>
              <h2 className="text-2xl">{item.title}</h2>
              <p className="text-sm">
                <strong>Worth borrowing</strong>
              </p>
              <p className="text-sm text-muted-foreground">{item.takeaway}</p>
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold underline underline-offset-4"
              >
                Read source <ExternalLink className="inline size-3" />
              </a>
              <Button asChild className="justify-self-start">
                <Link href={`/dashboard/ideas/${item.id}`}>
                  Make my version <ArrowRight />
                </Link>
              </Button>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-4 border bg-card p-5">
          No references match. Try a broader keyword such as “study” or
          “travel”.
        </p>
      )}
    </div>
  );
}
