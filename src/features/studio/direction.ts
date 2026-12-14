import type { Profile } from "@/features/account/profile";
const prompts = {
  Fitness: ["your gym bag", "a rest day", "the thing you always pack first"],
  Lifestyle: [
    "your favourite mug",
    "your morning routine",
    "the first thing you do after waking up",
  ],
  Travel: [
    "your packed bag",
    "a day away",
    "one thing you wish you had packed",
  ],
  Learning: ["your notebook", "a study break", "one idea that finally clicked"],
};
export function direction(profile: Profile, silent: boolean) {
  const [object, theme, detail] = prompts[profile.niche];
  return silent
    ? [
        ["0–3s", "Frame " + object + " in a wide shot."],
        ["3–7s", "Cut to your expression. Hold still for a beat."],
        ["7–10s", "Zoom in on " + object + ". Add a line about " + theme + "."],
      ]
    : [
        ["0–5s", "Start with a question about " + theme + "."],
        ["5–15s", "Show " + object + " and talk about " + detail + "."],
        ["15–20s", "Return to camera. Leave viewers with one takeaway."],
      ];
}
