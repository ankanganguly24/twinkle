import "server-only";
import { z } from "zod";
import type { Profile } from "@/features/account/profile";
import { youtubeIdeaSchema, type YouTubeIdea } from "./ideas-schema";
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
): Promise<YouTubeIdea[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return [];
  const parameters = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoDuration: "short",
    videoEmbeddable: "true",
    safeSearch: "strict",
    maxResults: "20",
    order: "viewCount",
    publishedAfter: new Date(Date.now() - 30 * 86400000).toISOString(),
    q: [profile.niche, query, "short video"].filter(Boolean).join(" ").slice(0, 180),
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
  return parsed.data.items.slice(0, 20).flatMap((item) => {
    const id = item.id.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id) || seen.has(id)) return [];
    const thumbnail =
      item.snippet.thumbnails.high?.url ??
      item.snippet.thumbnails.medium?.url ??
      item.snippet.thumbnails.default?.url;
    const result = youtubeIdeaSchema.safeParse({
      id,
      title: item.snippet.title.slice(0, 300),
      description: item.snippet.description.slice(0, 1000),
      channel: item.snippet.channelTitle.slice(0, 200),
      publishedAt: item.snippet.publishedAt,
      thumbnailUrl: safeThumbnail(thumbnail, id),
      url: `https://www.youtube.com/watch?v=${id}`,
    });
    if (!result.success) return [];
    seen.add(id);
    return [result.data];
  });
}
