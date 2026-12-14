import type { Metadata } from "next";
import { Frame } from "@/features/marketing/frame";
import { Hero } from "@/features/marketing/components/hero";
import { VideoComparison } from "@/features/marketing/components/video-comparison";
import { CreativeDirector } from "@/features/marketing/components/creative-director";
import { HowItWorks } from "@/features/marketing/components/how-it-works";
import { EditingDemo } from "@/features/marketing/components/editing-demo";
import { Challenge } from "@/features/marketing/components/challenge";
import { Faq } from "@/features/marketing/components/faq";
import { FinalCta } from "@/features/marketing/components/final-cta";
import { Plans } from "@/features/pricing/plans";

const title = "Twinkle — Make your first fitness Reel";
const description =
  "Find an idea for your first fitness Reel or YouTube Short. Try the shot planner and watch a fitness editing demo.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, type: "website", siteName: "Twinkle" },
  twitter: { card: "summary_large_image", title, description },
};

export default function Home() {
  return (
    <Frame>
      <Hero />
      <VideoComparison />
      <CreativeDirector />
      <HowItWorks />
      <EditingDemo />
      <Challenge />
      <Plans />
      <Faq />
      <FinalCta />
    </Frame>
  );
}
