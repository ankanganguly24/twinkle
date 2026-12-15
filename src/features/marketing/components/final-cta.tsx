import Image from "next/image";
import { StudioAction } from "@/features/marketing/studio-action";

export function FinalCta() {
  return (
    <section
      className="overflow-hidden bg-primary"
      aria-labelledby="final-title"
    >
      <div className="wrap final-layout">
        <div className="relative z-10 pt-14 pb-6 md:py-20">
          <h2 id="final-title" className="max-w-[580px]">
            Your first fitness Reel starts here.
          </h2>
          <p className="mt-5 text-lg">
            Bring your ideas, your footage or just yourself.
          </p>
          <StudioAction variant="destructive" size="lg" className="mt-7 focus-visible:ring-foreground" />
        </div>
        <div className="final-photo" aria-hidden>
          <Image
            src="/phone-caption.png"
            fill
            sizes="(max-width: 767px) 80vw, 450px"
            alt=""
            className="object-contain object-top"
          />
        </div>
      </div>
    </section>
  );
}
