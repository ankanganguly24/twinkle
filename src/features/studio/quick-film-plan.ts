import type { Profile } from "../account/profile";
import type { ReelBrief } from "./reel-brief";
import type { FilmingSetup } from "./reel-planner.ts";

export function isQuickSilentSetup(setup: FilmingSetup) {
  return setup.silent && setup.seconds !== undefined && setup.seconds <= 30;
}

const nextSteps: Record<Profile["niche"], string> = {
  Lifestyle: "I’ll write my first task.",
  Fitness: "I’ll pick my first exercise.",
  Travel: "I’ll pick one place to visit.",
  Learning: "I’ll write one question.",
};

export const quickFilmReference: NonNullable<ReelBrief["reference"]> = {
  id: "implementation-intentions",
  title: "Implementation Intentions: Strong Effects of Simple Plans",
  url: "https://bpb-us-e1.wpmucdn.com/wp.nyu.edu/dist/c/6235/files/2019/02/gollwitzer-1999-implementation-intentions.pdf",
  source: "American Psychologist",
  date: "1999-07",
  dateLabel: "Published",
  takeaway: "The paper describes linking a cue to a specific action using an if–then plan.",
};

export function quickFilmPlan(niche: Profile["niche"], setup: FilmingSetup) {
  const recordingSeconds = setup.seconds ?? 10;
  const hook = "My next move?";
  const payoff = `When ${setup.seated ? "I stand up" : "I finish filming"}, ${nextSteps[niche]}`;
  const textOnly = recordingSeconds < 6;
  const shot = setup.existing
    ? `Use one still moment from your clips for ${recordingSeconds} seconds.`
    : setup.seated
      ? `Stay in your chair. Hold the phone still and record one ${recordingSeconds}-second front-camera shot.`
      : `Hold the phone still and record one ${recordingSeconds}-second shot.`;
  return {
    title: "My next move in one sentence",
    script: textOnly ? "One small next step." : `Opening: ${hook} Payoff: ${payoff}`,
    ...(textOnly ? {} : { hook, payoff }),
    shots: [shot + " Add the text after filming. Keep the audio muted."],
    why: "One still shot is enough to share a concrete next step. The source explains linking a future moment to a specific action.",
    recordingSeconds,
    source: {
      title: quickFilmReference.title,
      url: quickFilmReference.url,
      supports: quickFilmReference.takeaway,
    },
  };
}
