import type { Profile } from "../account/profile";
import { references } from "./references.ts";

type Topic = {
  researchTopic: string;
  title: string;
  script: string;
  detail: string;
  takeaway: string;
  source?: { title: string; url: string; supports: string };
};

const topics: Record<Profile["niche"], readonly Topic[]> = {
  Fitness: [
    {
      researchTopic: "first gym session beginner",
      title:
        "What to do when you walk into the gym and don’t know where to start",
      script:
        "When I feel unsure where to start, I pick one movement I know and begin with a light warm-up. If equipment is unfamiliar, I ask a trainer to show me around.",
      detail: "Show a simple list of the first movement you would choose.",
      takeaway: "End with the one thing you would do first.",
    },
    {
      researchTopic: "bodyweight squat form",
      title: "One bodyweight squat cue to try",
      script:
        "For a bodyweight squat, I start with my feet a little wider than my hips. I keep my heels down as I lower, then stand back up.",
      detail: "Show the starting position with your feet in frame.",
      takeaway: "Repeat the cue once in your own words.",
      source: {
        title: "ACE bodyweight squat guide",
        url: "https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/",
        supports:
          "The starting position and keeping the heels on the floor during the squat.",
      },
    },
    {
      researchTopic: "gym bag essentials",
      title: "What I pack for a short gym session",
      script:
        "For a short session, I keep my bag simple. Here are the three things I reach for first, and why I bring each one.",
      detail: "Show three items from your gym bag, one at a time.",
      takeaway: "Name the one item you always remember.",
    },
  ],
  Travel: [
    {
      researchTopic: "travel packing essentials",
      title: "One thing I wish I’d packed for my last trip",
      script:
        "One thing I wish I’d packed for my last trip was a charger I could reach easily. Now I keep it in the small pocket of my bag. What do you always pack?",
      detail:
        "Show the item you would keep within reach, or point to it in your bag.",
      takeaway: "End by asking viewers what they always pack.",
    },
    {
      researchTopic: "plan day trip",
      title: "The first thing I check before a day away",
      script:
        "Before a day away, I check how I’m getting back. Knowing my route home helps me decide when to head out.",
      detail:
        "Show a simple route sketch or a map with private details hidden.",
      takeaway: "Share one thing you check before leaving.",
    },
    {
      researchTopic: "travel memories souvenir",
      title: "A small travel moment worth keeping",
      script:
        "My favorite travel memories are sometimes the smallest ones. Here’s a moment I would keep, and what made it memorable to me.",
      detail: "Show a photo or souvenir from a moment you remember.",
      takeaway: "Describe what made that moment memorable.",
    },
  ],
  Lifestyle: [
    {
      researchTopic: "prepare night before morning routine",
      title: "One small thing that makes my morning easier",
      script:
        "One small thing that makes my morning easier is putting what I need by the door the night before. Here’s what I set out for tomorrow.",
      detail: "Show one item you prepare the night before.",
      takeaway: "Share why you keep this part of your routine.",
    },
    {
      researchTopic: "desk reset organization",
      title: "My three-minute desk reset",
      script:
        "When my desk feels crowded, I clear just enough space for the next task. Here’s what I put away and what I leave out.",
      detail: "Show the part of your desk you clear first.",
      takeaway: "Point out what stays on your desk.",
    },
    {
      researchTopic: "daily reset routine",
      title: "A little routine I come back to",
      script:
        "Here’s a small routine I come back to when my day feels busy. I’ll show you the first step and why it works for me.",
      detail: "Show one object or note you use in the routine.",
      takeaway: "Explain when you use the routine.",
    },
  ],
  Learning: [
    {
      researchTopic: "learn topic examples",
      title: "One way I start learning a new topic",
      script:
        "When I start a new topic, I write down one question I want to answer. Then I look for an example that helps me explain it in my own words.",
      detail: "Show a notebook page with one question and an example.",
      takeaway: "Invite viewers to try writing their own question.",
    },
    {
      researchTopic: "explain complex ideas",
      title: "How I explain a tricky idea to myself",
      script:
        "When an idea feels tricky, I try explaining it in one sentence. If I get stuck, I find a simple example and try again.",
      detail: "Show a short example beside your one-sentence explanation.",
      takeaway: "Share the sentence you ended up with.",
    },
    {
      researchTopic: "study break routine",
      title: "A study break I can actually keep short",
      script:
        "When I take a study break, I write down where I’ll restart. That way I can come back to one clear next step.",
      detail: "Show the note you leave for your next session.",
      takeaway: "Read out your next step.",
    },
  ],
};

export function reelResearchTopic(niche: Profile["niche"], index: number) {
  return topics[niche][index % topics[niche].length].researchTopic;
}

export type FilmingSetup = {
  minutes: number;
  seconds?: number;
  seated: boolean;
  silent: boolean;
  existing: boolean;
  indoors: boolean;
  ugc: boolean;
  sleeping: boolean;
};

export function parseFilmingSetup(
  value: string,
  format: Profile["format"],
): FilmingSetup {
  const text = value.toLowerCase();
  const time = text.match(/\b(\d{1,3})\s*(?:minutes?|mins?|m)\b/);
  const writtenTime = text.match(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)\s+minutes?\b/,
  );
  const numbers: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
  };
  const shortTime = text.match(/\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)\s*(?:seconds?|secs?|s)\b/);
  const seconds = shortTime ? (numbers[shortTime[1]] ?? Number(shortTime[1])) : undefined;
  return {
    ...(seconds !== undefined && seconds > 0 ? { seconds } : {}),
    minutes: Math.max(
      1,
      Math.min(
        60,
        time ? Number(time[1]) : writtenTime ? numbers[writtenTime[1]] : 5,
      ),
    ),
    seated: /\b(chair|sitting|seated|sit down|at my desk)\b/.test(text),
    silent:
      format === "Silent vlog" ||
      /\b(loud|noisy|noise|silent|quiet|sleeping|asleep|bedtime|no talking|no voice|no voiceover|can(?:'|’)t (?:talk|speak|record)|cannot (?:talk|speak|record)|do not want to (?:talk|speak)|don't want to (?:talk|speak))\b/.test(
        text,
      ),
    existing:
      /\b(already have clips|have clips|existing clips|footage|recorded)\b/.test(
        text,
      ),
    indoors: /\b(indoors|inside|at home|in my room)\b/.test(text),
    ugc: /\b(?:ugc|user[- ]generated content|product demo|brand content)\b/.test(text),
    sleeping: /\b(?:sleeping|asleep|bedtime)\b/.test(text),
  };
}

export function getReelPlan(
  niche: Profile["niche"],
  index: number,
  setup: FilmingSetup,
  alternate = false,
) {
  const topic = topics[niche][index % topics[niche].length];
  if (setup.ugc) {
    const referenceId = {
      Fitness: "starting-activity",
      Lifestyle: "sleep-habits",
      Travel: "travel-checklist",
      Learning: "study-strategies",
    }[niche];
    const reference = references.find(item => item.id === referenceId);
    const subject = niche === "Lifestyle" && setup.sleeping
      ? "one thing I already use in my bedtime routine"
      : {
          Fitness: "one piece of gear I actually use in my workout",
          Lifestyle: "one everyday item I use in my routine",
          Travel: "one travel essential I pack and use",
          Learning: "one study tool I actually use",
        }[niche];
    const title = setup.silent
      ? `A no-talking UGC demo of ${subject}`
      : `A personal UGC demo of ${subject}`;
    const script = setup.silent
      ? `Opening text: “A little look at ${subject}.” Show how it fits into your routine, then close with: “What would you add to yours?”`
      : `Show ${subject} in your own routine. Explain what you use it for, then ask viewers what they would add to theirs.`;
    return {
      title,
      researchTopic: `silent ${niche.toLowerCase()} UGC product demo`,
      script,
      scriptLabel: setup.silent ? "Words for the screen" : "Words to say",
      shots: setup.silent
        ? [
            "Open on a close-up of the item with a short text hook.",
            "Show how you personally use it; keep the camera and product in frame.",
            "Finish with one honest takeaway or a question on screen.",
          ]
        : [
            "Show the item and say why it is part of your routine.",
            "Demonstrate how you personally use it.",
            "End with an honest takeaway and invite a response.",
          ],
      why: `A UGC-style demonstration shows your own experience in a few clear shots. ${setup.silent ? "It uses on-screen text, so you can film quietly." : "It keeps your personal use at the center."} Avoid claims you cannot support.`,
      ...(reference ? { source: { title: reference.title, url: reference.url, supports: reference.takeaway } } : {}),
    };
  }
  const shots =
    setup.minutes <= 2 && !setup.existing
      ? [
          alternate
            ? setup.silent
              ? "Frame one close-up of a note or object and put the opening line on screen."
              : "Frame one close-up of a note or object and record a short voiceover."
            : setup.seated
              ? "Stay seated and frame one short take."
              : "Frame one short take on a steady phone.",
          setup.silent
            ? "Put the words on screen and hold the frame long enough to read."
            : "Deliver the opening and takeaway in the same take.",
        ]
      : setup.existing
        ? [
            alternate
              ? "Start with your strongest existing close-up."
              : "Pick an existing clip or still that introduces the topic.",
            topic.detail.replace(/^Show /, "Find a clip or still showing "),
            "Finish with a title card containing your takeaway.",
          ]
        : setup.silent
          ? [
              alternate
                ? "Start with a close-up from a steady phone. Add the script as on-screen text."
                : "Frame the opening on a steady phone. Add the script as on-screen text in short lines.",
              `${topic.detail} Use text to guide the viewer.`,
              `${topic.takeaway} End on a text card.`,
            ]
          : [
              alternate
                ? "Start with a close-up of a note or object and read the opening as voiceover."
                : setup.seated
                  ? "Sit in your chair and frame a short opening to camera."
                  : "Start with a short opening to camera.",
              setup.seated || setup.indoors
                ? `${topic.detail} Use a photo or sketch at your desk if the subject is elsewhere.`
                : topic.detail,
              alternate
                ? "Use a close-up of your note or object while you read the final line as voiceover."
                : topic.takeaway,
            ];
  const why = [
    `This topic matches your ${niche.toLowerCase()} profile.`,
    setup.existing
      ? "It uses footage you already have."
      : setup.seated
        ? "You can film it from your chair."
        : setup.indoors
          ? "You can film it indoors."
          : "It needs one simple setup.",
    setup.silent
      ? `Use on-screen text and keep the setup within ${setup.minutes} minutes.`
      : `Keep the recording within your ${setup.minutes} minutes.`,
  ].join(" ");
  const script =
    setup.minutes <= 2
      ? (topic.script.match(/^[^.!?]+[.!?]/)?.[0] ?? topic.script)
      : topic.script;
  return {
    ...topic,
    script,
    shots,
    why,
    scriptLabel:
      setup.silent || setup.existing ? "Words for the screen" : "Words to say",
  };
}

export function countReelTopics(niche: Profile["niche"]) {
  return topics[niche].length;
}
