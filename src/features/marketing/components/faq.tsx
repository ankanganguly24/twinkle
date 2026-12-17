import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const questions = [
  [
    "How does Twinkle choose an idea for me?",
    "Today uses your creator profile and what you can film right now to shape a short idea and shot plan. Your likes and skips can guide future recommendations.",
  ],
  [
    "Can I record or bring in a video?",
    "Yes. Record up to 60 seconds in a supported browser or choose existing clips. Your footage stays on your device unless you choose a cloud upload for editing.",
  ],
  [
    "Can I edit and export my own video?",
    "Yes. The editor supports a multi-clip timeline, timed captions, caption looks, speech tools and vertical MP4 exports. 720p exports are free; the first 1080p export for a saved edit uses 10 tokens.",
  ],
  [
    "Can I add music or sound effects?",
    "You can upload MP3 or WAV audio you have permission to use, place it on the timeline and adjust levels. Twinkle does not include a licensed music catalog yet.",
  ],
  [
    "What happens to cloud footage?",
    "Cloud upload is optional. Source clips expire seven days after upload. Your saved project title and edit history remain after the media expires.",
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
