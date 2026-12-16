import type { Profile } from "../account/profile";
import type { Inspiration } from "./ideas-schema";

const topicByNiche: Record<Profile["niche"], [string, string, string]> = {
  Fitness: [
    "My two-minute warm-up setup",
    "What can I get ready in two minutes?",
    "I make room, set out what I need, and choose the first move before I start.",
  ],
  Lifestyle: [
    "My evening reset in three steps",
    "What makes tomorrow morning easier?",
    "I clear one surface, put my essentials in one place, and pick the first thing I'll do tomorrow.",
  ],
  Travel: [
    "What I keep within reach on a day trip",
    "What goes in the easiest pocket to reach?",
    "I pick one item I expect to use, put it where I can grab it quickly, and show where it goes.",
  ],
  Learning: [
    "How I remember one thing I learned",
    "What can I explain without looking at my notes?",
    "I close my notes, explain one idea in my own words, and open them to check what I missed.",
  ],
};

export function createLocalInspiration(
  profile: Pick<Profile, "niche" | "format" | "language">,
  notes: string,
): Inspiration {
  const [title, question, demo] = topicByNiche[profile.niche];
  const questionHook = /\b(question|ask|quiz)\b|\?/i.test(notes);
  const quickCuts = /\b(fast|quick|jump cuts?|pacing)\b/i.test(notes);
  const silent = profile.format === "Silent vlog";
  const hinglish = profile.language === "Hinglish";
  const hook = questionHook
    ? hinglish ? "Ek chhota sa sawaal:" : question
    : hinglish ? "Yeh mera simple tareeka hai." : "Here’s one thing I do to make this easier.";
  const ending = hinglish
    ? "Aap apna ek step choose karke try karo."
    : "Pick one step that works for you and try it next time.";
  return {
    title,
    hook,
    script: [hook, hinglish ? title + ". " + demo : demo, ending].join(" "),
    originalAngle: "Show a small routine from your own experience. Use your reference notes to guide the opening and pacing.",
    structure: [
      questionHook ? "Open with a question." : "Show the point of the video in the first frame.",
      quickCuts ? "Cut between two quick views of the demonstration." : "Use one clear demonstration.",
      "End with one step viewers can try.",
    ],
    shots: [
      silent ? "Put the hook on screen over a steady shot of your setup." : "Deliver the hook to camera.",
      quickCuts ? "Film two short views of the same action." : "Film one close-up of the main action.",
      silent ? "Put the final tip on a separate text card." : "Close on camera with one practical tip.",
    ],
  };
}
