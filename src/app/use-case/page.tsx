import Link from "next/link";
import { Frame } from "@/features/marketing/frame";
import { Stories } from "@/features/marketing/stories";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
export const metadata = { title: "Use cases" };
const steps = [
  [
    "Find a story",
    "Tell Twinkle how much time you have and whether you want to talk. Choose a practical shot list for a workout, a lesson or a quiet vlog.",
  ],
  [
    "Capture the moment",
    "Use the camera on your phone and follow the timed cues. A single talking take works too.",
  ],
  [
    "Shape the cut",
    "Bring your clips into the studio to preview the sequence. Planned editing features include automatic cuts, English and Hinglish captions and sound mixing.",
  ],
];
export default function UseCase() {
  return (
    <Frame>
      <section className="wrap py-20 grid md:grid-cols-2 gap-12" id="guide">
        <div>
          <div className="kicker">How it works</div>
          <h1 className="mt-6 mb-9">
            A plan for your
            <br />
            next <span className="text-primary">10 seconds.</span>
          </h1>
          <Button asChild>
            <Link href="/signup">
              Plan my shoot <ArrowRight />
            </Link>
          </Button>
        </div>
        <Accordion
          className="self-center"
          type="single"
          collapsible
          defaultValue="0"
        >
          {steps.map(([title, body], i) => (
            <AccordionItem value={String(i)} key={title}>
              <AccordionTrigger className="text-xl font-semibold">
                <span>
                  0{i + 1}　{title}
                </span>
              </AccordionTrigger>
              <AccordionContent className="text-base">{body}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
      <Stories />
    </Frame>
  );
}
