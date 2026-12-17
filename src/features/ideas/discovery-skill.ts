import type { Profile } from "../account/profile";
import type { DiscoveryIdea } from "./ideas-schema";

export const discoveryInstructions = [
  "Develop three original short-form video concepts directly tied to the user's brief.",
  "Cover three distinct viewer intents: a first step, a before-and-after comparison, and a practical lesson.",
  "Use the creator's niche, format and language. Honor explicit constraints on filming time, location, speech and existing clips.",
  "For each idea write a specific title, an opening hook, a concrete payoff, a ready-to-film script, two to four short shots, and a reason it fits the brief.",
  "For silent filming or existing footage, use on-screen text and describe shots that can be filmed or reused under those constraints.",
  "Never claim these ideas are sourced, trending, or backed by views. Do not invent links, results or personal experiences.",
].join(" ");

const examples = {
  Fitness: "one setup or movement cue viewers can see",
  Lifestyle: "one item or small routine change you can show",
  Travel: "one packing choice or route decision you can show",
  Learning: "one worked example or tool you can show",
} satisfies Record<Profile["niche"], string>;

export function localDiscoveryIdeas(
  brief: string,
  profile: Pick<Profile, "niche" | "format" | "language" | "audience">,
  setup: { silent: boolean; seated: boolean; existing: boolean; seconds?: number; ugc?: boolean },
): DiscoveryIdea[] {
  const input = brief.trim() || profile.niche;
  const topic = input.length > 84 ? `${input.slice(0, 83).trimEnd()}…` : input;
  const visual = setup.ugc ? "one product detail you can demonstrate" : examples[profile.niche];
  const hinglish = profile.language === "Hinglish";
  const audience = profile.audience || "a viewer trying this for the first time";
  const textOnly = setup.silent || setup.existing;
  const capture = setup.existing ? "Use a clip you already have"
    : setup.seated ? "Keep the phone fixed and stay seated" : "Use one fixed phone angle";
  const short = setup.seconds !== undefined && setup.seconds <= 15;
  const angles = [
    {
      title: `The first step · ${topic}`,
      hook: hinglish ? "Pehle yeh ek step try karo." : "Start with this one step.",
      payoff: hinglish ? "Aage badhne se pehle yeh ek baar karo." : "Try this once before you add anything else.",
      show: `Show ${visual} as it happens, then point out exactly where to start.`,
      reason: "A visible starting point makes the brief feel doable.",
    },
    {
      title: `One change, side by side · ${topic}`,
      hook: hinglish ? "Same setup, bas ek change." : "Same setup. One change.",
      payoff: hinglish ? "Dono compare karo. Jo kaam kare, woh rakho." : "Compare the two and keep what works for you.",
      show: `Show two versions of ${visual}. Change just one detail and label it.`,
      reason: "A direct comparison gives the viewer something concrete to notice.",
    },
    {
      title: `What to check first · ${topic}`,
      hook: hinglish ? "Try karne se pehle yeh check karo." : "Before you try it, check this.",
      payoff: hinglish ? "Agli baar shuru karne se pehle yeh dekh lo." : "Use this check before your next attempt.",
      show: `Use ${visual} and point out one detail you check before starting.`,
      reason: "A single check gives the viewer something to remember and use.",
    },
  ];

  return angles.map(({ title, hook, payoff, show, reason }) => ({
    title, hook, payoff,
    script: `${textOnly ? "On-screen text" : "Opening line"}: ${hook}\n${topic}\n${show}\n${payoff}`,
    shots: [
      `${capture}. Open with the hook over the first ${short ? "moment" : "view"} of your example.`,
      `${short ? "In the same clip, " : ""}${short ? show[0].toLowerCase() + show.slice(1) : show} End with the payoff${textOnly ? " as text" : ""}.`,
    ],
    why: `For ${audience}, ${reason[0].toLowerCase() + reason.slice(1)}`,
  }));
}
