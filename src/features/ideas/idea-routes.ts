import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  AccountApiError,
  getOwnAccount,
} from "@/features/account/firebase-api";
import { getSessionToken, sameOrigin } from "@/features/account/auth-routes";
import { getReelPlan, parseFilmingSetup } from "@/features/studio/reel-planner";
import { consumeIdeaProviderRequest } from "./idea-limits";
import {
  filmNowInputSchema,
  ideaSearchInputSchema,
} from "./ideas-schema";
import {
  adaptIdeaWithOpenRouter,
  generateDiscoveryIdeas,
  generateIdeaWithOpenRouter,
} from "./ideas-provider";
import { IdeaApiError } from "./idea-routes-error";
import { focusedSearchQuery, researchTerms } from "./research-relevance";
import { searchYoutubeShortCandidates } from "./youtube-discovery";
import { rankTrendingVideos } from "./trend-ranking";
import { trendResultLimit } from "./trend-order";
import { clearCreatorMemory, readCreatorMemory, saveCreatorFeedback } from "./creator-memory";
import { feedbackInputSchema, preferenceContext } from "./creator-memory-schema";
import { isQuickSilentSetup, quickFilmPlan } from "@/features/studio/quick-film-plan";
import { getDailyIdea } from "./daily-idea";
import { localDiscoveryIdeas } from "./discovery-skill";

const headers = { "Cache-Control": "no-store" };

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers });
}

function errorReply(error: unknown) {
  if (error instanceof IdeaApiError || error instanceof AccountApiError)
    return reply({ error: error.message }, error.status);
  return reply({ error: "Idea discovery is temporarily unavailable." }, 503);
}

async function readJson(request: NextRequest): Promise<unknown> {
  if (
    request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !==
    "application/json"
  ) {
    throw new IdeaApiError(415, "Use application/json.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new IdeaApiError(400, "Missing request body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      throw new IdeaApiError(413, "Request is too large.");
    }
    chunks.push(chunk.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new IdeaApiError(400, "Invalid JSON.");
  }
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new IdeaApiError(400, "Invalid request fields.");
  return result.data;
}

async function ownProfile(request: NextRequest) {
  const account = await getOwnAccount(getSessionToken(request));
  if (!account.profile)
    throw new IdeaApiError(409, "Complete your creator profile first.");
  return { uid: account.user.uid, profile: account.profile };
}

export async function handleFilmNow(request: NextRequest) {
  try {
    if (!sameOrigin(request)) throw new IdeaApiError(403, "Origin not allowed.");
    const { uid, profile } = await ownProfile(request);
    const input = parse(filmNowInputSchema, await readJson(request));
    if (input.action === "daily") {
      const result = await getDailyIdea(uid, profile, input.setup, input.readOnly);
      if (result.kind === "ready") return reply(result.idea);
      if (result.kind === "unsourced") return reply({ error: "We couldn’t verify a relevant source for today’s idea. Try again later." }, 422);
      if (result.kind === "empty") return new Response(null, { status: 204, headers });
      return reply({ pending: true }, 202);
    }
    const setup = parseFilmingSetup(input.setup, profile.format);
    if (isQuickSilentSetup(setup)) return reply({
      plan: quickFilmPlan(profile.niche, setup),
      poweredByAI: false,
      mode: setup.existing ? "existing" : "quiet",
    });
    const fallback = getReelPlan(
      profile.niche,
      input.index,
      setup,
      input.alternate,
    );

    const current = input.action === "adapt" ? input.currentIdea : undefined;
    const localPlan =
      current && current.title !== fallback.title
        ? {
            title: current.title,
            script: current.script,
            shots: [
              setup.existing
                ? "Choose an existing clip that introduces your idea."
                : setup.seated
                  ? "Set your phone at eye level and frame the opening from your seat."
                  : "Pick one steady angle and frame your opening.",
              setup.silent || setup.existing
                ? "Use the main line as on-screen text and finish with your takeaway."
                : "Deliver the opening and takeaway in one take.",
            ],
            why: `This uses a single setup and fits within ${setup.minutes} minutes.`,
          }
        : fallback;

    if (!input.useAI || !process.env.OPENROUTER_API_KEY)
      return reply({
        plan: localPlan,
        poweredByAI: false,
        message: input.useAI
          ? "AI is unavailable right now. Here’s a local plan."
          : "Your local plan is ready.",
      });

    try {
      await consumeIdeaProviderRequest(uid, "openrouter");
    } catch (error) {
      if (error instanceof IdeaApiError) throw error;
      return reply({
        plan: localPlan,
        poweredByAI: false,
        message: "AI is unavailable right now. Here’s a local plan.",
      });
    }
    const generated = current
      ? await adaptIdeaWithOpenRouter(profile, setup, current)
      : await generateIdeaWithOpenRouter(profile, setup, fallback.title);

    if (!generated)
      return reply({
        plan: localPlan,
        poweredByAI: false,
        message: "AI is unavailable right now. Here’s a local plan.",
      });
    return reply({ plan: { ...generated }, poweredByAI: true });
  } catch (error) {
    return errorReply(error);
  }
}

export async function handleIdeaSearch(request: NextRequest) {
  try {
    const { uid, profile } = await ownProfile(request);
    const params = request.nextUrl.searchParams;
    if (
      new Set(params.keys()).size !== [...params.keys()].length ||
      [...params.keys()].some((key) => !["q", "days", "region", "minViews"].includes(key))
    ) {
      throw new IdeaApiError(400, "Use each supported filter at most once.");
    }
    const queryInput = parse(
      ideaSearchInputSchema,
      Object.fromEntries(params),
    );
    const query = queryInput.q || profile.niche;
    if (!researchTerms(query).length) throw new IdeaApiError(400, "Describe the subject you want to research.");
    let youtubeAvailable = Boolean(process.env.YOUTUBE_API_KEY);
    if (youtubeAvailable) {
      try {
        await consumeIdeaProviderRequest(uid, "youtube");
        const [videos, memory] = await Promise.all([
          searchYoutubeShortCandidates(query, profile, queryInput),
          readCreatorMemory(uid),
        ]);
        const skipped = new Set(memory.filter(item => item.kind === "youtube" && item.reaction === "skip").map(item => item.id));
        let candidates = videos.filter(video => !skipped.has(video.id));
        const focused = focusedSearchQuery(query);
        if (!candidates.length && focused && focused !== query.toLowerCase()) {
          await consumeIdeaProviderRequest(uid, "youtube");
          candidates = (await searchYoutubeShortCandidates(focused, profile, queryInput, query))
            .filter(video => !skipped.has(video.id));
        }
        if (candidates.length) {
          if (process.env.OPENROUTER_API_KEY && candidates.length > 1) {
            try {
              await consumeIdeaProviderRequest(uid, "openrouter");
              const result = await rankTrendingVideos(candidates, profile.niche, query, preferenceContext(memory));
              return reply({ ...result, youtubeAvailable: true });
            } catch {
              console.warn("Discovery ranking unavailable; returning relevant videos");
            }
          }
          return reply({ youtube: candidates.slice(0, trendResultLimit), ranking: "youtube", youtubeAvailable: true });
        }
      } catch (error) {
        youtubeAvailable = false;
        console.warn("Video discovery unavailable", { status: error instanceof IdeaApiError ? error.status : 503 });
      }
    }
    const setup = parseFilmingSetup(query, profile.format);
    let ideas = localDiscoveryIdeas(query, profile, setup);
    if (process.env.OPENROUTER_API_KEY) {
      try {
        await consumeIdeaProviderRequest(uid, "openrouter");
        ideas = await generateDiscoveryIdeas(profile, query, setup) ?? ideas;
      } catch {
        console.warn("Discovery idea generation unavailable; returning local concepts");
      }
    }
    return reply({ youtube: [], ideas, youtubeAvailable, ranking: "youtube" });
  } catch (error) {
    return errorReply(error);
  }
}

export async function handleCreatorFeedback(request: NextRequest) {
  try {
    if (request.method !== "GET" && !sameOrigin(request))
      throw new IdeaApiError(403, "Origin not allowed.");
    const { uid } = await ownProfile(request);
    if (request.method === "GET") return reply({ items: await readCreatorMemory(uid) });
    if (request.method === "DELETE") {
      await clearCreatorMemory(uid);
      return new Response(null, { status: 204, headers });
    }
    const input = parse(feedbackInputSchema, await readJson(request));
    return reply({ items: await saveCreatorFeedback(uid, input) });
  } catch (error) {
    return errorReply(error);
  }
}
