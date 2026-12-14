import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Frame } from "@/features/marketing/frame";
import { Art } from "@/features/marketing/art";
import { Stories } from "@/features/marketing/stories";
export default function Home() {
  return (
    <Frame>
      <section className="wrap grid md:grid-cols-2 items-center pt-12 md:pt-16 gap-6 overflow-clip">
        <div className="pb-5 md:pb-16">
          <div className="kicker">Your personal AI director</div>
          <h1 className="title mt-6">
            You film.
            <br />
            <span className="text-primary">We edit.</span>
          </h1>
          <p className="max-w-[450px] text-lg md:text-[21px] tracking-tight mt-7">
            Turn everyday footage into Reels and Shorts. Try a shot plan today.
            Smart cuts and timed captions are coming next.
          </p>
          <div className="flex items-center gap-5 mt-8 flex-wrap">
            <Button asChild size="lg">
              <Link href="/signup">
                Start creating <ArrowRight />
              </Link>
            </Button>
            <Link
              className="font-ui text-sm underline underline-offset-4 font-medium"
              href="/use-case"
            >
              See how it works
            </Link>
          </div>
          <p className="mt-4 text-sm font-ui">
            First video free at launch. No card required.
          </p>
        </div>
        <div className="self-end">
          <Art />
        </div>
      </section>
      <Stories />
    </Frame>
  );
}
