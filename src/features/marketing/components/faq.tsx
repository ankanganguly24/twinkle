import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const questions = [
  [
    "Can I record in my browser?",
    "Yes, in a supported browser. Allow camera and microphone access, then record up to 60 seconds. You can also choose a clip from your device.",
  ],
  [
    "Can I upload a video I already recorded?",
    "Yes. Choose up to six video clips for local playback. If you already have a good take, you can go straight to the clip preview.",
  ],
  [
    "Can I export for Instagram Reels and YouTube Shorts?",
    "Twinkle plans to export a 9:16 MP4 for both platforms. You can watch the manually assembled example today. Exporting your own footage is in development.",
  ],
  [
    "Can I bring my own photos or clips for cutaways?",
    "Timed cutaways are planned. The knee-photo example shows how an attached image can stay lined up with the same phrase after a cut.",
  ],
  [
    "How will music work?",
    "The planned editor can mix a cleared music bed under your voice. If you want to add a platform track in Instagram or YouTube, the planned export can leave the music bed off.",
  ],
  [
    "What happens to my footage?",
    "The current clip preview plays the files directly from your device. Twinkle does not upload those files. If a future processing feature needs a transfer, Twinkle will ask first.",
  ],
  [
    "Can I make a video for free?",
    "Yes. You can plan, edit and export at 720p for free. Starter tokens let you try 1080p on one saved edit. Paid token packs are shown as a preview.",
  ],
];

export function Faq() {
  return (
    <section
      className="wrap grid gap-8 py-16 md:grid-cols-[0.7fr_1fr] md:gap-16 md:py-24"
      aria-labelledby="faq-title"
    >
      <div>
        <p className="kicker">FAQ</p>
        <h2 id="faq-title" className="mt-5">
          Good to know.
        </h2>
      </div>
      <Accordion
        type="single"
        collapsible
        className="border-y border-foreground/25"
      >
        {questions.map(([question, answer]) => (
          <AccordionItem
            key={question}
            value={question}
            className="border-foreground/20"
          >
            <AccordionTrigger className="font-ui text-sm sm:py-5 sm:text-base">
              {question}
            </AccordionTrigger>
            <AccordionContent className="max-w-lg">
              <p>{answer}</p>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
