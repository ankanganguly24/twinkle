import type { Profile } from "../account/profile";

export type Reference = {
  id: string;
  niche: Profile["niche"];
  title: string;
  source: string;
  url: string;
  date: string;
  dateLabel: "Updated" | "Published" | "Reviewed";
  takeaway: string;
  keywords: string;
  script: string;
  shots: string[];
};

// Editorial references reviewed for this library. Dates describe the source or review.
export const references: readonly Reference[] = [
  {
    id: "starting-activity",
    niche: "Fitness",
    title: "Steps for Getting Started With Physical Activity",
    source: "CDC",
    url: "https://www.cdc.gov/healthy-weight-growth/physical-activity/getting-started.html",
    date: "2025-12-04",
    dateLabel: "Updated",
    takeaway:
      "The page organizes practical ways to start around common obstacles.",
    keywords: "beginner gym activity exercise time walking routine",
    script:
      "If you’re unsure where to start, choose an activity, place and time you enjoy. Start slowly and build from there. What would fit your day?",
    shots: [
      "Open to camera with the question.",
      "Show a note with an activity, place and time.",
      "Return to camera with your own example.",
    ],
  },
  {
    id: "bodyweight-squat",
    niche: "Fitness",
    title: "Bodyweight Squat",
    source: "ACE Fitness",
    url: "https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/",
    date: "2026-12-15",
    dateLabel: "Reviewed",
    takeaway:
      "The guide breaks the movement into a starting position and phases.",
    keywords: "squat strength form legs gym beginner",
    script:
      "Here’s one way to set up a bodyweight squat. Start with your feet a little wider than your hips. Keep your heels down as you lower and stand back up.",
    shots: [
      "Frame the starting stance from the side.",
      "Show one controlled rep with feet in frame.",
      "Repeat the cue to camera.",
    ],
  },
  {
    id: "travel-checklist",
    niche: "Travel",
    title: "International Travel Checklist",
    source: "U.S. Department of State",
    url: "https://travel.state.gov/en/international-travel/planning/checklist.html",
    date: "2025-08-11",
    dateLabel: "Updated",
    takeaway:
      "The checklist groups destination research and document preparation into steps for U.S. travelers.",
    keywords: "travel packing passport documents trip planning checklist",
    script:
      "Before an international trip, I make a list of the documents I’ll need and check the destination’s requirements. I keep copies separate from the originals.",
    shots: [
      "Open with a shot of a closed travel folder.",
      "Show a checklist with all private details hidden.",
      "Share one preparation step to camera.",
    ],
  },
  {
    id: "travel-safety",
    niche: "Travel",
    title: "Studying Abroad",
    source: "U.S. Department of State",
    url: "https://travel.state.gov/en/international-travel/planning/safety-tips/studying.html",
    date: "2025-08-11",
    dateLabel: "Updated",
    takeaway:
      "The page points to preparation and safety resources for U.S. students abroad.",
    keywords: "travel studying abroad students safety planning",
    script:
      "Planning a study trip abroad? Start by checking the destination guidance and making a list of questions for your program. Share the questions that helped you prepare.",
    shots: [
      "Open with a notebook and the question.",
      "Show your own questions on a page.",
      "End with one thing to check before leaving.",
    ],
  },
  {
    id: "healthy-sleep",
    niche: "Lifestyle",
    title: "Good Sleep for Good Health",
    source: "NIH News in Health",
    url: "https://newsinhealth.nih.gov/2021/04/good-sleep-good-health",
    date: "2021-04",
    dateLabel: "Published",
    takeaway:
      "The article separates sleep duration, quality and schedule when explaining healthy sleep.",
    keywords: "sleep evening routine bedtime wellness habits",
    script:
      "When I plan my evening, I try to leave room for a consistent bedtime. Here’s the small step I use to wind down. Your routine may look different.",
    shots: [
      "Open with an evening routine question.",
      "Show one item you prepare for bedtime.",
      "Describe your own wind-down step.",
    ],
  },
  {
    id: "sleep-habits",
    niche: "Lifestyle",
    title: "Healthy Sleep Habits",
    source: "National Heart, Lung, and Blood Institute",
    url: "https://www.nhlbi.nih.gov/health/sleep-deprivation/healthy-sleep-habits",
    date: "2026-12-15",
    dateLabel: "Reviewed",
    takeaway:
      "The guide lists practical ways to make time for sleep and prepare for bed.",
    keywords: "sleep routine rest bedtime schedule habits",
    script:
      "One part of my evening routine is setting a reminder to wind down. Here’s what I put aside before bed.",
    shots: [
      "Frame a simple evening reminder.",
      "Show a device or book you put aside.",
      "Explain the routine in your own words.",
    ],
  },
  {
    id: "retrieval-practice",
    niche: "Learning",
    title: "Retrieval Practice",
    source: "UC San Diego Psychology",
    url: "https://psychology.ucsd.edu/undergraduate-program/undergraduate-resources/academic-writing-resources/effective-studying/retrieval-practice.html",
    date: "2026-12-15",
    dateLabel: "Reviewed",
    takeaway:
      "The guide explains recalling material and then checking it against course notes.",
    keywords: "study learning memory exams recall notes",
    script:
      "Here’s how I check what I remember. I close my notes, write what I can recall, then reopen them to check what I missed.",
    shots: [
      "Show an open notebook.",
      "Close it and write a short recall note.",
      "Compare the note with the original.",
    ],
  },
  {
    id: "study-strategies",
    niche: "Learning",
    title: "Effective Study Strategies",
    source: "Cornell Learning Strategies Center",
    url: "https://lsc.cornell.edu/how-to-study/studying-for-and-taking-exams/effective-study-strategies/",
    date: "2026-12-15",
    dateLabel: "Reviewed",
    takeaway:
      "The center describes blank page testing and spacing practice across sessions.",
    keywords: "study learning exams spaced practice revision",
    script:
      "When I revise, I spread practice across sessions. Here’s how I leave a question for the next session and check my answer when I return.",
    shots: [
      "Show a question in your notes.",
      "Sketch two study sessions on a calendar.",
      "Explain how you check the answer.",
    ],
  },
];

export function searchReferences(keyword: string, niche: Profile["niche"]) {
  const terms = keyword.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return references.filter((item) => item.niche === niche);
  return references
    .filter((item) => {
      const searchable =
        `${item.title} ${item.source} ${item.niche} ${item.keywords} ${item.takeaway}`.toLowerCase();
      return terms.every((term) => searchable.includes(term));
    })
    .slice(0, 6);
}
