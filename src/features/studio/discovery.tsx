"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Profile } from "@/features/account/profile";
import { auth } from "@/features/account/firebase";
import {
  ideasSearchResponseSchema,
  inspirationResponseSchema,
  type Inspiration,
  type YouTubeIdea,
} from "@/features/ideas/ideas-schema";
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
  const [youtubeResults, setYoutubeResults] = useState<YouTubeIdea[]>([]);
  const [youtubeRanking, setYoutubeRanking] = useState<"perplexity" | "youtube">("youtube");
  const [youtubeMessage, setYoutubeMessage] = useState("");
  const [searchingYoutube, setSearchingYoutube] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [creatorNotes, setCreatorNotes] = useState("");
  const [shareNotesWithAI, setShareNotesWithAI] = useState(false);
  const [inspiration, setInspiration] = useState<Inspiration | null>(null);
  const [inspirationSource, setInspirationSource] = useState("");
  const [inspirationMessage, setInspirationMessage] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const router = useRouter();
  const { prepareBrief } = useDashboard();
  const selected = references.find((item) => item.id === referenceId);

  async function searchYoutube(value: string) {
    const user = auth().currentUser;
    if (!user) {
      setYoutubeMessage("Sign in again to search for video ideas.");
      return;
    }
    setSearchingYoutube(true);
    setYoutubeResults([]);
    setYoutubeMessage("Searching YouTube for short-form references…");
    try {
      const params = new URLSearchParams({ q: value });
      const response = await fetch(`/api/ideas/search?${params}`, {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const error =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "YouTube discovery is temporarily unavailable.";
        throw new Error(error);
      }
      const result = ideasSearchResponseSchema.parse(payload);
      setYoutubeResults(result.youtube);
      setYoutubeRanking(result.ranking);
      setYoutubeMessage(
        result.message ??
          (result.youtube.length
            ? `${result.youtube.length} recent videos found.`
            : "No short-form matches came back. Try a broader search."),
      );
    } catch (error) {
      setYoutubeResults([]);
      setYoutubeMessage(
        error instanceof Error
          ? error.message
          : "YouTube discovery is temporarily unavailable.",
      );
    } finally {
      setSearchingYoutube(false);
    }
  }

  async function analyzeInspiration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = auth().currentUser;
    if (!user) {
      setInspirationMessage("Sign in again to use AI inspiration.");
      return;
    }
    if (!shareNotesWithAI) {
      setInspirationMessage("Choose the AI consent box before sending your notes.");
      return;
    }
    setAnalyzing(true);
    setInspiration(null);
    setInspirationMessage("Creating an original idea from your notes…");
    try {
      const response = await fetch("/api/ideas/inspiration", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await user.getIdToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceUrl,
          creatorNotes,
          consent: true,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const error =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "AI inspiration is temporarily unavailable.";
        throw new Error(error);
      }
      const result = inspirationResponseSchema.parse(payload);
      setInspiration(result.analysis);
      setInspirationSource(result.sourceUrl);
      setInspirationMessage(
        result.poweredByAI
          ? "Your AI brief is ready. It’s based on your notes."
          : "AI generation is unavailable right now. Here’s a local draft you can edit.",
      );
    } catch (error) {
      setInspiration(null);
      setInspirationMessage(
        error instanceof Error
          ? error.message
          : "AI inspiration is temporarily unavailable.",
      );
    } finally {
      setAnalyzing(false);
    }
  }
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
        Explore reviewed sources and YouTube short-form candidates, then make
        an original version that fits your creator setup.
      </p>
      <form
        className="mt-6 flex flex-col gap-3 border bg-card p-4 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          const nextQuery = keyword.trim();
          setQuery(nextQuery);
          void searchYoutube(nextQuery);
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
        <Button type="submit" className="self-end" disabled={searchingYoutube}>
          <Search /> {searchingYoutube ? "Searching…" : "Search references"}
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">Twinkle shares your search and niche with YouTube and uses OpenRouter to rank public video results.</p>
      <section className="mt-5 border bg-secondary p-4 md:p-5" aria-labelledby="inspiration-title">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4" />
          <h2 id="inspiration-title" className="text-xl">Use a public Short or Reel as inspiration</h2>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Paste a public YouTube video or Instagram Reel link and describe what you
          noticed. Twinkle uses your notes to suggest an original approach. It
          does not fetch, watch or download the linked video.
        </p>
        <form className="mt-4 grid gap-3" onSubmit={analyzeInspiration}>
          <label className="grid gap-2 text-sm font-semibold" htmlFor="inspiration-url">
            Public video link
            <Input
              id="inspiration-url"
              type="url"
              required
              maxLength={2048}
              placeholder="https://www.youtube.com/shorts/… or instagram.com/reel/…"
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold" htmlFor="inspiration-notes">
            What do you want to borrow? (structure, pacing, framing)
            <textarea
              id="inspiration-notes"
              className="min-h-24 border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              required
              minLength={10}
              maxLength={1000}
              placeholder="For example: opens with a question, switches angles twice, ends with one practical tip."
              value={creatorNotes}
              onChange={(event) => setCreatorNotes(event.target.value)}
            />
          </label>
          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={shareNotesWithAI}
              onChange={(event) => setShareNotesWithAI(event.target.checked)}
              required
            />
            <span>
              I agree to send these notes, the platform, and my niche, format
              and language to OpenRouter to create this idea. The video itself
              and its URL are not sent to the AI provider.
            </span>
          </label>
          <Button type="submit" className="justify-self-start" disabled={analyzing}>
            {analyzing ? "Working…" : "Make an original idea"} <ArrowRight />
          </Button>
        </form>
        <p className="mt-3 text-sm text-muted-foreground" role="status" aria-live="polite">
          {inspirationMessage}
        </p>
        {inspiration && (
          <article className="mt-4 grid gap-4 border bg-card p-4 md:p-5">
            <div>
              <p className="kicker">Original direction</p>
              <h3 className="mt-2 text-2xl">{inspiration.title}</h3>
              <p className="mt-2 text-sm"><strong>Hook:</strong> {inspiration.hook}</p>
              <p className="mt-2 text-sm text-muted-foreground">{inspiration.originalAngle}</p>
              <a className="mt-2 inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4" href={inspirationSource} target="_blank" rel="noreferrer">
                Open source video <ExternalLink className="size-3" />
              </a>
            </div>
            <div>
              <h4 className="font-semibold">Structure to learn from</h4>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {inspiration.structure.map((step, index) => <li key={`${step}-${index}`}>{step}</li>)}
              </ol>
            </div>
            <div>
              <h4 className="font-semibold">Your script</h4>
              <blockquote className="mt-2 border-l-4 border-primary bg-background p-4 text-sm leading-relaxed">{inspiration.script}</blockquote>
              <ol className="mt-3 grid gap-2 text-sm">
                {inspiration.shots.map((shot, index) => <li key={`${shot}-${index}`}>{index + 1}. {shot}</li>)}
              </ol>
            </div>
            <Button
              className="justify-self-start"
              onClick={() => {
                const platform = inspirationSource.includes("instagram.com") ? "Instagram" : "YouTube";
                const date = new Date().toISOString().slice(0, 10);
                prepareBrief(
                  addCreatorContext(
                    {
                      title: inspiration.title,
                      script: inspiration.script,
                      shots: inspiration.shots,
                      why: inspiration.originalAngle,
                      reference: {
                        id: `creator-inspiration-${date}`,
                        title: inspiration.title,
                        source: platform,
                        url: inspirationSource,
                        date,
                        dateLabel: "Reviewed",
                        takeaway: inspiration.originalAngle,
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
          </article>
        )}
      </section>
      <p className="mt-5 text-sm text-muted-foreground" role="status">
        {query ? `Results for “${query}”` : `${profile.niche} references`} ·{" "}
        {results.length} found
      </p>
      <p className="mt-2 text-sm text-muted-foreground" role="status" aria-live="polite">
        {youtubeMessage}
      </p>
      {youtubeResults.length > 0 && (
        <section className="mt-3" aria-labelledby="youtube-results-title">
          <h2 id="youtube-results-title" className="text-xl">Top YouTube references</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {youtubeRanking === "perplexity" ? "Ranked by Perplexity Decider for your topic." : "Shown in YouTube view order."} Videos were posted in the last 30 days and are under four minutes.
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {youtubeResults.map((item, index) => (
              <article key={item.id} className="grid content-start gap-3 border bg-card p-4">
                <p className="text-xs font-semibold text-muted-foreground">
                  {index === 0 ? (youtubeRanking === "perplexity" ? "#1 · Top pick" : "#1 · Most viewed in these results") : `#${index + 1}`}
                </p>
                <h3 className="text-xl">{item.title}</h3>
                <p className="text-xs text-muted-foreground">{item.channel}{item.publishedAt ? ` · ${item.publishedAt.slice(0, 10)}` : ""}</p>
                {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
                <details className="border p-3">
                  <summary className="cursor-pointer text-sm font-semibold">Preview video</summary>
                  <div className="mt-3 aspect-video">
                    <iframe
                      className="size-full"
                      src={`https://www.youtube-nocookie.com/embed/${item.id}`}
                      title={`YouTube video: ${item.title}`}
                      loading="lazy"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allow="accelerometer; autoplay; encrypted-media; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                </details>
                <div className="flex flex-wrap gap-2">
                  <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 border px-3 text-sm font-semibold underline underline-offset-4">
                    Open YouTube <ExternalLink className="size-3" />
                  </a>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSourceUrl(item.url);
                      document.getElementById("inspiration-url")?.focus();
                    }}
                  >
                    Use as inspiration
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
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
