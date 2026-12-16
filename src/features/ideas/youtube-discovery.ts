import "server-only";
import { z } from "zod";
import type { Profile } from "@/features/account/profile";
import { youtubeIdeaSchema, type YouTubeIdea, type IdeaSearchInput } from "./ideas-schema";
import { fitsResearchAudience, selectResearchMatches } from "./research-relevance";
import { IdeaApiError } from "./idea-routes-error";

const imageSchema = z.object({ url: z.string().url() }).optional();
const youtubeResponseSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.object({ videoId: z.string() }),
        snippet: z.object({
          title: z.string(),
          description: z.string().optional().default(""),
          channelTitle: z.string(),
          publishedAt: z.string().optional(),
          thumbnails: z.object({
            high: imageSchema,
            medium: imageSchema,
            default: imageSchema,
          }),
        }),
      }),
    )
    .default([]),
});

const commonEntities: Record<string, string> = {
  amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ",
};
function decodeTitle(text: string) {
  return text.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|[a-z]+);/gi, (encoded: string, entity: string) => {
    if (!entity.startsWith("#")) return commonEntities[entity] ?? encoded;
    const hex = entity[1]?.toLowerCase() === "x";
    const point = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point > 31 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
      ? String.fromCodePoint(point) : encoded;
  });
}

function safeThumbnail(value: string | undefined, videoId: string) {
  if (!value) return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "i.ytimg.com")
    return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return url.toString();
}

export async function searchYoutubeShortCandidates(
  query: string,
  profile: Profile,
  filters: Pick<IdeaSearchInput, "days" | "region" | "minViews">,
  intent = query || profile.niche,
): Promise<YouTubeIdea[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return [];
  const parameters = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoDuration: "short",
    videoEmbeddable: "true",
    safeSearch: "strict",
    maxResults: "50",
    order: "relevance",
    publishedAfter: new Date(Date.now() - Number(filters.days) * 86400000).toISOString(),
    q: query || profile.niche,
    relevanceLanguage: profile.language === "Hinglish" ? "hi" : "en",
    ...(filters.region === "global" ? {} : { regionCode: filters.region }),
    key: apiKey,
  });
  let response: Response;
  try {
    response = await fetch(
      `https://youtube.googleapis.com/youtube/v3/search?${parameters.toString()}`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
  } catch {
    throw new IdeaApiError(502, "YouTube discovery is temporarily unavailable.");
  }
  if (!response.ok)
    throw new IdeaApiError(502, "YouTube discovery is temporarily unavailable.");
  const parsed = youtubeResponseSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!parsed.success)
    throw new IdeaApiError(502, "YouTube returned an unexpected response.");

  const seen = new Set<string>();
  const candidates = parsed.data.items.flatMap((item) => {
    const id = item.id.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id) || seen.has(id)) return [];
    const thumbnail =
      item.snippet.thumbnails.high?.url ??
      item.snippet.thumbnails.medium?.url ??
      item.snippet.thumbnails.default?.url;
    const result = youtubeIdeaSchema.safeParse({
      id,
      title: decodeTitle(item.snippet.title).slice(0, 300),
      description: decodeTitle(item.snippet.description).slice(0, 1000),
      channel: item.snippet.channelTitle.slice(0, 200),
      publishedAt: item.snippet.publishedAt,
      thumbnailUrl: safeThumbnail(thumbnail, id),
      url: `https://www.youtube.com/watch?v=${id}`,
    });
    if (!result.success) return [];
    seen.add(id);
    return [result.data];
  });
  const matches = selectResearchMatches(candidates, intent);
  if (!matches.length) return [];
  const details = new URLSearchParams({
    part: "statistics,status",
    id: matches.map(video => video.id).join(","),
    fields: "items(id,statistics(viewCount,likeCount,commentCount),status(embeddable,privacyStatus,madeForKids))",
    key: apiKey,
  });
  try {
    const response = await fetch(`https://youtube.googleapis.com/youtube/v3/videos?${details}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error("Statistics unavailable");
    const { items } = statisticsSchema.parse(await response.json());
    const stats = new Map(items.map(item => [item.id, item]));
    const qualified = matches.flatMap(video => {
      const counts = stats.get(video.id);
      return counts?.statistics && counts.status?.embeddable !== false &&
        (!counts.status?.privacyStatus || counts.status.privacyStatus === "public") &&
        fitsResearchAudience(intent, video.title, counts.status?.madeForKids) &&
        counts.statistics.viewCount >= Number(filters.minViews)
        ? [{ ...video, ...counts.statistics }]
        : [];
    });
    return selectResearchMatches(qualified, intent).slice(0, 20);
  } catch {
    throw new IdeaApiError(502, "YouTube performance data is temporarily unavailable.");
  }
}

const publicCount = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative());
const statisticsSchema = z.object({
  items: z.array(z.object({
    id: z.string(),
    statistics: z.object({
      viewCount: publicCount,
      likeCount: publicCount.optional(),
      commentCount: publicCount.optional(),
    }).optional(),
    status: z.object({
      embeddable: z.boolean().optional(),
      privacyStatus: z.string().optional(),
      madeForKids: z.boolean().optional(),
    }).optional(),
  })),
});
