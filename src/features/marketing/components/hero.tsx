import Link from "next/link";
import { ArrowDown } from "lucide-react";
import { StudioAction } from "@/features/marketing/studio-action";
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
          Plan a video around what you can film today, then shape your take with timed captions, speech tools and a vertical export.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <StudioAction size="lg" className="hero-action" />
          <Link
            className="inline-flex min-h-11 items-center gap-2 font-ui text-sm font-medium underline underline-offset-4"
            href="#the-edit"
          >
            Watch a before and after{" "}
            <ArrowDown className="size-4" aria-hidden />
          </Link>
        </div>
        <p className="font-ui text-xs">
          Start with a free 720p export. Your first 10 tokens unlock 1080p on one saved edit.
        </p>
      </div>
      <Art />
    </section>
  );
}
