import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Frame } from "@/features/marketing/frame";
import { fitnessWeek } from "@/features/marketing/fitness-examples";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Fitness use cases" };
const examples = [
  {
    ...fitnessWeek[0],
    id: "spoken-tip",
    result:
      "Keep the opening cue, cut directly to the side-angle rep, then return to camera for the takeaway. Put English captions over the spoken take.",
  },
  {
    ...fitnessWeek[3],
    id: "existing-clips",
    result:
      "Open with the existing clip, replay the key moment closer, and end with an on-screen takeaway. This version works without recording new dialogue.",
  },
];

export default function UseCase() {
  return (
    <Frame>
      <section id="guide" className="wrap py-16 md:py-24">
        <p className="kicker">Fitness use cases</p>
        <h1 className="mt-5 max-w-3xl">Two ways to make a fitness Reel.</h1>
        <p className="mt-4 max-w-xl text-lg">
          Start with a spoken tip when you have a quiet moment. When filming is
          difficult, make a post from clips you already have.
        </p>
        <div className="mt-10 divide-y divide-foreground/25 border-y border-foreground/25">
          {examples.map(
            ({ id, title, format, hook, shots, result, photo, sample }) => (
              <article
                id={id}
                key={id}
                className="grid items-center gap-7 py-9 md:grid-cols-2 md:gap-12"
              >
                <div>
                  <p className="kicker">{format}</p>
                  <h2 className="mt-4 text-[clamp(2rem,4vw,3.5rem)]">
                    {title}
                  </h2>
                  <p className="mt-3 font-semibold">{hook}</p>
                  <ol className="my-5 list-decimal space-y-2 pl-5">
                    {shots.map((shot) => (
                      <li key={shot}>{shot}</li>
                    ))}
                  </ol>
                  <p>
                    <strong>Sample edit.</strong> {result}
                  </p>
                </div>
                <figure>
                  <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
                    <Image
                      src={photo}
                      alt=""
                      fill
                      sizes="(max-width:767px) 90vw, 550px"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="mt-2 font-ui text-xs">
                    {sample}
                  </figcaption>
                </figure>
              </article>
            ),
          )}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <Button asChild>
            <Link href="/signup">
              Try a shot plan <ArrowRight />
            </Link>
          </Button>
          <Link
            className="font-ui text-sm underline underline-offset-4"
            href="/#the-edit"
          >
            Watch the before and after
          </Link>
        </div>
      </section>
    </Frame>
  );
}
