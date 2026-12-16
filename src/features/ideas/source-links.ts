export type InspirationPlatform = "youtube" | "instagram";

export type NormalizedInspirationSource = {
  platform: InspirationPlatform;
  canonicalUrl: string;
};

export function normalizeInspirationSource(
  sourceUrl: string,
): NormalizedInspirationSource | null {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return null;
  const host = url.hostname.toLowerCase();
  const watchId = url.searchParams.get("v");
  if (
    ["youtube.com", "www.youtube.com"].includes(host) &&
    url.pathname === "/watch" &&
    url.searchParams.getAll("v").length === 1 &&
    watchId && /^[A-Za-z0-9_-]{11}$/.test(watchId)
  ) {
    return { platform: "youtube", canonicalUrl: `https://www.youtube.com/watch?v=${watchId}` };
  }
  if (
    ["youtube.com", "www.youtube.com"].includes(host) &&
    /^\/shorts\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname)
  ) {
    return {
      platform: "youtube",
      canonicalUrl: `https://www.youtube.com${url.pathname.replace(/\/$/, "")}`,
    };
  }
  if (
    ["instagram.com", "www.instagram.com"].includes(host) &&
    /^\/reel\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)
  ) {
    return {
      platform: "instagram",
      canonicalUrl: `https://www.instagram.com${url.pathname.replace(/\/$/, "")}/`,
    };
  }
  return null;
}
