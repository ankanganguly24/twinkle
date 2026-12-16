import type { Profile } from "@/features/account/profile";

const prompts: Record<Profile["niche"], readonly [string, string, string]> = {
  Fitness: [
    "First gym session for beginners with gym anxiety",
    "Bodyweight squat form mistakes side by side",
    "Resistance band workouts in a small apartment",
  ],
  Lifestyle: [
    "Morning habits for focus before checking your phone",
    "Desk reset before and after in a small room",
    "Evening routine for getting ready the night before",
  ],
  Travel: [
    "Carry-on packing mistakes for a weekend trip",
    "Budget day trip without a car",
    "Underrated things to do on a rainy city break",
  ],
  Learning: [
    "Retrieval practice using a blank sheet of paper",
    "Spaced repetition with a realistic study schedule",
    "Explaining a difficult concept with a visual analogy",
  ],
};

export function researchPrompts(profile: Profile) {
  const experience = profile.experience?.replace(/\s+/g, " ").trim();
  const usableTopic = experience && experience.length <= 72 && experience.split(" ").length <= 10 &&
    !/[@.!?/:]/.test(experience) && !/^(i|my|we|our)\b/i.test(experience);
  if (!usableTopic) return prompts[profile.niche];

  const angle = profile.format === "Silent vlog" ? "visual before and after" : "a beginner mistake and how to fix it";
  return [experience + ": " + angle, ...prompts[profile.niche].slice(0, 2)];
}
