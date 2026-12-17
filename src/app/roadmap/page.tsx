import type { Metadata } from "next";
import { Frame } from "@/features/marketing/frame";
import { Roadmap } from "@/features/marketing/roadmap";

export const metadata: Metadata = {
  title: "Roadmap",
  description: "See what is available in Twinkle today and what we plan to build next.",
};

export default function RoadmapPage() {
  return (
    <Frame>
      <Roadmap />
    </Frame>
  );
}
