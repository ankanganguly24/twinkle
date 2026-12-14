import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand";
import { Art } from "@/features/marketing/art";

export function Hero() {
  return (
    <section className="hero wrap" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="hero-eyebrow">
          <BrandMark className="size-6 -rotate-8" />
          For first-time fitness creators
        </p>
        <h1 className="title fitness-hero-title" id="hero-title">
          Make your first{" "}
          <span className="hero-headline-highlight">
            <span>fitness Reel.</span>
          </span>
        </h1>
        <p className="hero-lead">
          Get an idea, record or upload a take, and let Twinkle handle the cuts,
          captions, visuals, and sound.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <Button asChild size="lg" className="hero-action">
            <Link href="/signup">
              Try a shot plan <ArrowRight />
            </Link>
          </Button>
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-ui text-sm font-medium underline underline-offset-4"
            href="#the-edit"
          >
            Watch a before and after{" "}
            <ArrowDown className="size-4" aria-hidden />
          </Link>
        </div>
        <p className="font-ui text-xs">
          Shot planning is available today. Editing and MP4 export are in
          development.
        </p>
      </div>
      <Art />
    </section>
  );
}
