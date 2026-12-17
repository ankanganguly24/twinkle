"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { FeedbackControls, useCreatorFeedback } from "@/features/ideas/feedback-controls";
import { researchPrompts } from "@/features/ideas/research-prompts";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Profile } from "@/features/account/profile";
import { auth } from "@/features/account/firebase";
import {
  ideasSearchResponseSchema,
  type DiscoveryIdea,
  type YouTubeIdea,
} from "@/features/ideas/ideas-schema";
import { localDiscoveryIdeas } from "@/features/ideas/discovery-skill";
import { useDashboard } from "./dashboard-state";
import { addCreatorContext } from "./reel-brief";
import { parseFilmingSetup } from "./reel-planner";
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
  const [days, setDays] = useState("30");
  const [region, setRegion] = useState("global");
  const [minViews, setMinViews] = useState("1000");
  const [previewId, setPreviewId] = useState<string>();
  const [youtubeResults, setYoutubeResults] = useState<YouTubeIdea[]>([]);
  const [ideas, setIdeas] = useState<DiscoveryIdea[]>([]);
  const [youtubeRanking, setYoutubeRanking] = useState<"perplexity" | "youtube">("youtube");
  const [youtubeMessage, setYoutubeMessage] = useState("");
  const [searchingYoutube, setSearchingYoutube] = useState(false);
  const router = useRouter();
  const memory = useCreatorFeedback();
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
    setIdeas([]);
    setPreviewId(undefined);
    setYoutubeMessage("Checking videos against your brief…");
    const setup = parseFilmingSetup(value, profile.format);
    function showIdeas(plans = localDiscoveryIdeas(value, profile, setup)) {
      setIdeas(plans);
      setYoutubeMessage(`${plans.length} original ideas for your brief.`);
    }
    try {
      const params = new URLSearchParams({ q: value, days, region, minViews });
      const response = await fetch(`/api/ideas/search?${params}`, {
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        signal: AbortSignal.timeout(45_000),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 429 || response.status >= 500) {
          showIdeas();
          return;
        }
        const error =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "YouTube discovery is temporarily unavailable.";
        setYoutubeMessage(error);
        return;
      }
      const result = ideasSearchResponseSchema.parse(payload);
      if (!result.youtube.length) {
        showIdeas(result.ideas);
        return;
      }
      setYoutubeResults(result.youtube);
      setYoutubeRanking(result.ranking);
      setYoutubeMessage(
        result.message ?? `${result.youtube.length} recent videos found.`,
      );
    } catch {
      showIdeas();
    } finally {
      setSearchingYoutube(false);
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
    <div className="mx-auto max-w-6xl">
      <header className="border-b pb-5">
        <p className="kicker">Creator research</p>
        <h1 className="mt-2 text-4xl">Ideas &amp; inspirations</h1>
      </header>
      <form className="mt-6 grid gap-4 border bg-card p-5" onSubmit={event => {
        event.preventDefault();
        setQuery(keyword.trim());
        void searchYoutube(keyword.trim());
      }}>
        <label className="grid gap-2 text-lg font-semibold">
          What do you want inspiration for?
          <Input className="h-12" value={keyword} maxLength={300} required
            placeholder="e.g. A first gym session for someone with gym anxiety"
            onChange={event => setKeyword(event.target.value)} />
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">Region
            <select className="h-11 border bg-background px-3" value={region} onChange={event => setRegion(event.target.value)}>
              <option value="global">Global</option><option value="IN">India</option>
              <option value="US">United States</option><option value="GB">United Kingdom</option>
              <option value="CA">Canada</option><option value="AU">Australia</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Published
            <select className="h-11 border bg-background px-3" value={days} onChange={event => setDays(event.target.value)}>
              <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Minimum views
            <select className="h-11 border bg-background px-3" value={minViews} onChange={event => setMinViews(event.target.value)}>
              <option value="0">Any</option><option value="1000">1,000</option>
              <option value="10000">10,000</option><option value="100000">100,000</option>
            </select>
          </label>
          <Button type="submit" disabled={searchingYoutube || !keyword.trim()}>
            <Search /> {searchingYoutube ? "Researching…" : "Research videos"}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Research angles for you</span>
          {researchPrompts(profile).map(prompt => <Button key={prompt} variant="outline" size="sm"
            type="button" className="h-auto min-h-9 max-w-full whitespace-normal break-words text-left"
            disabled={searchingYoutube} onClick={() => {
              setKeyword(prompt);
              setQuery(prompt);
              void searchYoutube(prompt);
            }}>{prompt}</Button>)}
        </div>
      </form>
      <p className="mt-2 text-sm text-muted-foreground" role="status" aria-live="polite">
        {youtubeMessage}
      </p>
      <p className="text-sm text-muted-foreground" role="status">{memory.message}</p>
      {ideas.length > 0 && (
        <section className="mt-4" aria-labelledby="original-ideas-title">
          <h2 id="original-ideas-title" className="text-xl">Original ideas</h2>
          <p className="mt-1 text-sm text-muted-foreground">Filming concepts based on your brief.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ideas.map(idea => (
              <article key={idea.title} className="flex min-w-0 flex-col gap-3 break-words border bg-card p-4">
                <h3 className="text-xl">{idea.title}</h3>
                <p className="text-sm"><strong>Hook</strong> {idea.hook}</p>
                <p className="text-sm"><strong>Payoff</strong> {idea.payoff}</p>
                <p className="text-sm text-muted-foreground">{idea.why}</p>
                <Button type="button" className="mt-auto self-start" onClick={() => {
                  const setup = parseFilmingSetup(query, profile.format);
                  prepareBrief(addCreatorContext(idea, profile), setup.existing ? "existing" : setup.silent ? "quiet" : "spoken");
                  router.push("/dashboard/editor?brief=1");
                }}>Make this video <ArrowRight /></Button>
              </article>
            ))}
          </div>
        </section>
      )}
      {youtubeResults.length > 0 && (
        <section className="mt-3" aria-labelledby="youtube-results-title">
          <h2 id="youtube-results-title" className="text-xl">YouTube research results</h2>
          {youtubeRanking === "youtube" && (
            <p className="mt-1 text-xs text-muted-foreground">Ranked by topic fit and public performance</p>
          )}
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {youtubeResults.map((item, index) => (
              <article key={item.id} className="min-w-0 grid content-start gap-3 border bg-card p-4">
                <Image unoptimized src={item.thumbnailUrl} width={480} height={360} alt="" className="aspect-video w-full object-cover" />
                <p className="text-xs font-semibold text-muted-foreground">
                  {index === 0 ? (youtubeRanking === "perplexity" ? "#1 · Top pick" : "#1 · Best match") : `#${index + 1}`}
                </p>
                <h3 className="text-xl">{item.title}</h3>
                <p className="text-xs text-muted-foreground">{item.channel}{item.publishedAt ? ` · ${item.publishedAt.slice(0, 10)}` : ""}</p>
                <dl className="flex flex-wrap gap-x-3 gap-y-1 border-y py-2 text-sm">
                  {([["Views", item.viewCount], ["Likes", item.likeCount], ["Comments", item.commentCount]] as const)
                    .filter(([, count]) => count !== undefined)
                    .map(([label, count]) => <div key={label} className="flex gap-1"><dt>{label}</dt><dd className="font-semibold tabular-nums">{count?.toLocaleString()}</dd></div>)}
                </dl>
                <Button type="button" variant="outline" aria-expanded={previewId === item.id}
                  onClick={() => setPreviewId(previewId === item.id ? undefined : item.id)}>
                  {previewId === item.id ? "Close preview" : "Preview video"}
                </Button>
                {previewId === item.id && (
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
                )}
                <div className="flex flex-wrap gap-2">
                  <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 border px-3 text-sm font-semibold underline underline-offset-4">
                    Open YouTube <ExternalLink className="size-3" />
                  </a>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      void memory.update("POST", { kind: "youtube", id: item.id, title: item.title, reaction: "used" });
                      prepareBrief(
                        addCreatorContext(
                          {
                            title: item.title,
                            script: `Build an original ${profile.niche.toLowerCase()} video inspired by this topic.`,
                            shots: [
                              "Start with a clear, specific opening for your audience.",
                              "Share one practical takeaway viewers can try.",
                            ],
                            why: `This public video matched your research on ${keyword.trim() || profile.niche}.`,
                            reference: {
                              id: item.id,
                              title: item.title,
                              source: "YouTube",
                              url: item.url,
                              date: item.publishedAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
                              dateLabel: "Published",
                              takeaway: `Research reference for ${keyword.trim() || profile.niche}.`,
                            },
                          },
                          profile,
                        ),
                        profile.format === "Silent vlog" ? "quiet" : "spoken",
                      );
                      router.push("/dashboard/editor?brief=1");
                    }}
                  >
                    Use this topic
                  </Button>
                </div>
                <FeedbackControls memory={memory} target={{ kind: "youtube", id: item.id, title: item.title }} />
              </article>
            ))}
          </div>
        </section>
      )}
      {results.length > 0 && (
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
      )}
    </div>
  );
}
