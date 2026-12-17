import "server-only";
import { randomUUID } from "node:crypto";
import { projectStore } from "@/features/projects/project-store";
import type { Profile } from "@/features/account/profile";
import { getReelPlan, parseFilmingSetup, reelResearchTopic } from "@/features/studio/reel-planner";
import { isQuickSilentSetup, quickFilmPlan } from "@/features/studio/quick-film-plan";
import { readCreatorMemory } from "./creator-memory";
import { preferenceContext } from "./creator-memory-schema";
import { consumeIdeaProviderRequest } from "./idea-limits";
import { generateIdeaWithOpenRouter } from "./ideas-provider";
import { filmNowResponseSchema, ideaSearchInputSchema, type YouTubeIdea } from "./ideas-schema";
import { relevanceScore } from "./research-relevance";
import { searchYoutubeShortCandidates } from "./youtube-discovery";

const researchVersion = 2;
const researchFilters = ideaSearchInputSchema.parse({ days: "90", minViews: "0" });

export async function getDailyIdea(uid: string, profile: Profile, setupText: string, readOnly: boolean) {
  const db = projectStore();
  const ref = db.collection("dailyIdeas").doc(uid);
  const now = Date.now();
  const lease = randomUUID();
  const setup = parseFilmingSetup(setupText, profile.format);
  const quick = isQuickSilentSetup(setup);
  const claim = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    const cached = filmNowResponseSchema.safeParse(data?.idea);
    const active = cached.success && cached.data.nextIdeaAt && Date.parse(cached.data.nextIdeaAt) > now &&
      (cached.data.plan.source || (data?.researchVersion === researchVersion && cached.data.evidence?.length))
      ? cached.data : undefined;
    if (active && (readOnly || !quick || active.plan.recordingSeconds !== undefined))
      return { kind: "ready", idea: active } as const;
    if (!readOnly && quick) {
      const idea = filmNowResponseSchema.parse({
        plan: quickFilmPlan(profile.niche, setup),
        poweredByAI: false,
        evidence: [],
        mode: setup.existing ? "existing" : "quiet",
        ...(active && { feedbackId: new Date(now).toISOString() }),
        nextIdeaAt: active?.nextIdeaAt ?? new Date(now + 86_400_000).toISOString(),
      });
      tx.set(ref, { idea, index: data?.index ?? 0, researchVersion });
      return { kind: "ready", idea } as const;
    }
    if (typeof data?.leaseUntil === "number" && data.leaseUntil > now)
      return { kind: "pending" } as const;
    if (readOnly) return { kind: "empty" } as const;
    if (typeof data?.retryAfter === "number" && data.retryAfter > now && !(setup.ugc && setup.silent)) return { kind: "unsourced" } as const;
    const index = typeof data?.index === "number" ? (data.index + 1) % 3 : 0;
    tx.set(ref, { lease, leaseUntil: now + 55_000, index }, { merge: true });
    return { kind: "claimed", index, previousTitle: cached.data?.plan.title } as const;
  });
  if (claim.kind !== "claimed") return claim;

  const memory = await readCreatorMemory(uid);
  const rejectedTitles = new Set(memory.filter(item => item.kind === "daily" && item.reaction === "skip").map(item => item.title));
  const options = [0, 1, 2].map(offset => {
    const index = (claim.index + offset) % 3;
    return {
      plan: getReelPlan(profile.niche, index, setup, false),
      index,
      topic: reelResearchTopic(profile.niche, index),
    };
  }).filter(({ plan }) => !rejectedTitles.has(plan.title));
  const skipped = new Set(memory.filter(item => item.kind === "youtube" && item.reaction === "skip").map(item => item.id));
  let selected = options.find(({ plan }) => !!plan.source);
  let evidence: YouTubeIdea[] = [];
  if (process.env.YOUTUBE_API_KEY) {
    for (const option of options.slice(0, 2)) {
      try {
        await consumeIdeaProviderRequest(uid, "youtube");
        const query = setup.ugc
          ? `silent ${profile.niche} UGC demo ${option.topic}`
          : setup.silent ? `${option.topic} no talking` : option.topic;
        const matches = (await searchYoutubeShortCandidates(query, profile, researchFilters, option.topic))
          .filter(video => !skipped.has(video.id) && relevanceScore(option.topic, video.title, video.description, true) > 0);
        if (!matches.length) continue;
        selected = option;
        const channels = new Set<string>();
        evidence = matches.filter(video => {
          if (channels.has(video.channel)) return false;
          channels.add(video.channel);
          return true;
        }).slice(0, 3);
        break;
      } catch (error) {
        console.warn("Daily idea research unavailable", { type: error instanceof Error ? error.name : "unknown" });
        break;
      }
    }
  }
  if (!selected) {
    return db.runTransaction(async tx => {
      const snapshot = await tx.get(ref);
      if (snapshot.get("lease") !== lease) return { kind: "pending" } as const;
      tx.update(ref, { leaseUntil: 0, retryAfter: Date.now() + 120_000 });
      return { kind: "unsourced" } as const;
    });
  }
  const { plan: fallback, topic, index } = selected;

  let generated = null;
  if (evidence.length && process.env.OPENROUTER_API_KEY) {
    try {
      await consumeIdeaProviderRequest(uid, "openrouter");
      generated = await generateIdeaWithOpenRouter(profile, setup, fallback.title, {
        audience: profile.audience,
        experience: profile.experience,
        previousTitle: claim.previousTitle,
        preferences: preferenceContext(memory),
        topic,
        references: evidence.map(({ title, viewCount, publishedAt }) => ({ title, viewCount, publishedAt })),
      });
    } catch (error) {
      console.warn("Daily idea generation unavailable", { type: error instanceof Error ? error.name : "unknown" });
    }
  }

  if (generated && (rejectedTitles.has(generated.title) ||
      !relevanceScore(topic, generated.title, generated.script))) generated = null;
  const idea = filmNowResponseSchema.parse({
    plan: generated ?? fallback,
    poweredByAI: generated !== null,
    evidence,
    mode: setup.existing ? "existing" : setup.silent ? "quiet" : "spoken",
    nextIdeaAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  return db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (data?.lease !== lease) return { kind: "pending" } as const;
    tx.set(ref, { idea, index, researchVersion });
    return { kind: "ready", idea } as const;
  });
}
