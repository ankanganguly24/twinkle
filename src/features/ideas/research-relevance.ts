import type { YouTubeIdea } from "./ideas-schema";

const stopWords = new Set(
  ("a about actually after all an and are as at be before been best both but by can could do does for from get getting good had has have help here how i if in into is it its just like look looking make me more most my need new of on one or our please really research search see show similar simple short shorts so some than that the their them then there these they thing this those through tips to try up use very video videos want was watch way we what when where which while who why will with would you your idea ideas inspiration examples feels feel feels someone people around without using").split(" "),
);

const aliases: Record<string, string> = {
  workouts: "workout", exercise: "workout", exercises: "workout",
  gyms: "gym", routines: "routine", habits: "habit", mornings: "morning",
  beginner: "begin", beginners: "begin", beginning: "begin", starting: "begin",
  intimidating: "anxiety", intimidated: "anxiety", intimidation: "anxiety",
  anxious: "anxiety", nervous: "anxiety", anxiety: "anxiety",
  preparing: "prepare", preparation: "prepare", prep: "prepare", prepping: "prepare",
  children: "kids", child: "kids", toddlers: "kids", toddler: "kids",
  squats: "squat", travelling: "travel", traveling: "travel",
};

function tokenize(text: string) {
  return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

export function researchTerms(text: string) {
  return [...new Set(tokenize(text).filter(term => !stopWords.has(term)).map(term => aliases[term] ?? term))];
}

export function focusedSearchQuery(query: string) {
  return tokenize(query).filter(term => !stopWords.has(term)).slice(0, 12).join(" ");
}

export function relevanceScore(query: string, title: string, description = "", requireAllTerms = false) {
  const wanted = researchTerms(query);
  if (!wanted.length) return 0;
  const headline = new Set(researchTerms(title));
  // Ignore hashtag dumps and link lists as evidence of topic fit.
  const summary = new Set(researchTerms(description.split(/(?:\r?\n){2}|https?:\/\/|#/)[0].slice(0, 240)));
  const titleMatches = wanted.filter(term => headline.has(term)).length;
  const descriptionMatches = wanted.filter(term => !headline.has(term) && summary.has(term)).length;
  const required = requireAllTerms || wanted.length <= 3 ? wanted.length : Math.ceil(wanted.length * 0.65);
  if (titleMatches < (wanted.length >= 4 ? 2 : 1) || titleMatches + descriptionMatches < required) return 0;
  return (3 * titleMatches + descriptionMatches) / wanted.length;
}

export function fitsResearchAudience(query: string, title: string, madeForKids = false) {
  const childDirected = madeForKids || /\b(?:nursery rhymes?|kids songs?|cocomelon|pretend play|for (?:kids|toddlers|children))\b/i.test(title);
  return !childDirected || researchTerms(query).some(term => ["kids", "nursery", "parent", "parents", "parenting"].includes(term));
}

export function selectResearchMatches(videos: readonly YouTubeIdea[], query: string, now = Date.now()) {
  return videos.flatMap(video => {
    if (!fitsResearchAudience(query, video.title)) return [];
    const relevance = relevanceScore(query, video.title, video.description);
    if (!relevance) return [];
    const ageDays = video.publishedAt ? Math.max(1, (now - Date.parse(video.publishedAt)) / 86_400_000) : 90;
    const views = video.viewCount ?? 0;
    const response = ((video.likeCount ?? 0) + 3 * (video.commentCount ?? 0)) / Math.max(views, 1000);
    const score = relevance + Math.min(0.28, Math.log10(1 + views / ageDays) * 0.04) + Math.min(0.12, response);
    return [{ video, score }];
  }).sort((a, b) => b.score - a.score).map(({ video }) => video);
}
