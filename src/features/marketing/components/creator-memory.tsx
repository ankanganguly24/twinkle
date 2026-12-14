import { Bookmark, CircleUserRound } from "lucide-react";

const saved = [
  ["Content niche", "Fitness"],
  ["Caption language", "Hinglish"],
  ["On-camera format", "Silent vlog"],
];
const planned = [
  ["Editing style", "Clean cuts, quiet music"],
  ["Recording time", "10 minutes"],
  ["Creative preferences", "Show the movement from the side"],
  ["Recurring series", "Sunday reset"],
];

export function CreatorMemory() {
  return (
    <section
      className="wrap grid items-center gap-9 py-16 md:grid-cols-2 md:gap-16 md:py-24"
      aria-labelledby="memory-title"
    >
      <div>
        <p className="kicker">Your personal creative director</p>
        <h2 id="memory-title" className="mt-5">
          An editor that gets to know you.
        </h2>
        <p className="mt-5 max-w-md text-lg">
          Your style, your voice, your little preferences. Spend less time
          explaining yourself every time you create.
        </p>
        <p className="mt-4 max-w-md">
          Today you can update the details you share in your profile. In a
          future release, you’ll be able to choose which creative preferences
          Twinkle remembers.
        </p>
      </div>
      <div className="bg-card border border-foreground/20">
        <div className="flex items-center gap-4 bg-secondary p-5 md:p-6">
          <CircleUserRound className="size-8 shrink-0" aria-hidden />
          <div>
            <h3>Creator profile</h3>
            <p className="mt-1 font-ui text-xs">Example · Fitness creator</p>
          </div>
        </div>
        <div className="grid gap-6 p-5 md:p-6">
          {[
            { label: "Profile settings today", entries: saved },
            { label: "Planned · With your permission", entries: planned },
          ].map(({ label, entries }) => (
            <div key={label}>
              <p className="flex items-center gap-2 font-ui text-xs font-semibold uppercase tracking-wide">
                <Bookmark className="size-4" aria-hidden />
                {label}
              </p>
              <dl className="mt-2">
                {entries.map(([key, value]) => (
                  <div
                    className="grid grid-cols-2 gap-2 border-t py-2.5 text-sm"
                    key={key}
                  >
                    <dt>{key}</dt>
                    <dd className="text-right font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
