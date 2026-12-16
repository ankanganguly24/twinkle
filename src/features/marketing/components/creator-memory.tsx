import { ArrowDown, Heart, Lightbulb, ThumbsDown } from "lucide-react";

const timeline = [
  { label: "Hook", length: 5, style: "flex-[5] bg-primary" },
  { label: "Demo", length: 18, style: "flex-[18] bg-foreground text-background" },
  { label: "Takeaway", length: 7, style: "flex-[7] bg-secondary" },
];

export function CreatorMemory() {
  return (
    <section className="wrap py-16 md:py-24" aria-labelledby="memory-title">
      <div className="border-t pt-8 md:pt-12">
        <h2 id="memory-title" className="max-w-3xl">An idea that feels like something you’d make.</h2>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          As you react to ideas and choose what to make, Twinkle remembers your preferences for the next brief.
        </p>
      </div>
      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <figure className="grid content-start gap-4 border bg-card p-5 md:p-8">
          <figcaption className="text-sm font-semibold text-muted-foreground">Example · How your feedback shapes a brief</figcaption>
          <ul className="grid gap-2">
            <li className="flex items-center gap-3 border p-3 text-sm">
              <Heart aria-hidden className="size-5 shrink-0 text-primary" />
              <span><strong>Love</strong> · One exercise shown from two angles</span>
            </li>
            <li className="flex items-center gap-3 border p-3 text-sm">
              <ThumbsDown aria-hidden className="size-5 shrink-0" />
              <span><strong>Skip</strong> · A long intro before the demo</span>
            </li>
          </ul>
          <ArrowDown aria-hidden className="size-4" />
          <div className="flex items-start gap-3 bg-secondary p-4">
            <Lightbulb aria-hidden className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide">Next brief</p>
              <p className="mt-1 font-semibold">Show the squat first. Switch angles to make the cue clear.</p>
            </div>
          </div>
        </figure>
        <figure className="grid content-between gap-7 border bg-card p-5 md:p-8">
          <div>
            <figcaption className="text-sm font-semibold text-muted-foreground">Example · 30-second fitness Reel</figcaption>
            <h3 className="mt-3 text-2xl">One cue. One rep. One takeaway.</h3>
          </div>
          <div>
            <ol className="flex min-h-14 gap-1" aria-label="Example Reel timeline">
              {timeline.map(({ label, length, style }) => (
                <li key={label} className={`grid min-w-0 place-items-center font-ui text-xs font-semibold ${style}`}>
                  <span>{length}s<span className="sr-only"> {label}</span></span>
                </li>
              ))}
            </ol>
            <dl className="mt-4 grid gap-2 text-sm">
              <div className="grid grid-cols-[6rem_1fr] gap-2 border-b pb-2"><dt className="font-semibold">Hook · 5s</dt><dd>Show one rep from the front.</dd></div>
              <div className="grid grid-cols-[6rem_1fr] gap-2 border-b pb-2"><dt className="font-semibold">Demo · 18s</dt><dd>Switch to the side view and explain your cue.</dd></div>
              <div className="grid grid-cols-[6rem_1fr] gap-2"><dt className="font-semibold">Takeaway · 7s</dt><dd>Repeat the cue in one line.</dd></div>
            </dl>
          </div>
        </figure>
      </div>
    </section>
  );
}
