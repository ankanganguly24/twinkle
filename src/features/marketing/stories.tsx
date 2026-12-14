import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

const stories = [
  {
    title: "Fitness",
    photo: "fitness.jpg",
    body: "Turn your workouts and advice into content worth saving.",
    style: "Quick cuts · Rep counter",
    treatment: "08 / 12",
    treatmentClass:
      "right-4 top-4 bg-primary text-foreground font-ui font-bold",
    imageStyle: "object-[center_40%]",
  },
  {
    title: "Lifestyle",
    photo: "morning.webp",
    body: "Give everyday moments a story.",
    style: "Slow cuts · Ambient sound",
    treatment: "Slow mornings",
    treatmentClass: "right-4 top-4 bg-secondary text-foreground italic",
    imageStyle: "object-center",
  },
  {
    title: "Education",
    photo: "learning.webp",
    body: "Explain complicated things beautifully.",
    style: "Step titles · Detail shots",
    treatment: "01  Write it out",
    treatmentClass:
      "left-4 top-4 border border-card/60 bg-foreground text-card font-ui",
    imageStyle: "object-center",
  },
  {
    title: "Travel and vlogs",
    photo: "hike.jpg",
    body: "Turn scattered clips into memorable experiences.",
    style: "Wide shots · Place titles",
    treatment: "The Alpine trail",
    treatmentClass: "right-4 top-4 bg-foreground text-card font-semibold",
    imageStyle: "object-center",
  },
];

export function Stories() {
  return (
    <section
      className="bg-foreground py-16 text-card md:py-24"
      aria-labelledby="creators-title"
    >
      <div className="wrap">
        <p className="kicker">Made for real creators</p>
        <h2 id="creators-title" className="mt-5 max-w-3xl">
          Whatever your thing is, make it yours.
        </h2>
        <div className="creator-grid mt-9 md:mt-14">
          {stories.map(
            ({
              title,
              photo,
              body,
              style,
              imageStyle,
              treatment,
              treatmentClass,
            }) => (
              <Link
                key={title}
                href="/use-case#guide"
                className="creator-story group"
              >
                <div className="creator-photo">
                  <Image
                    src={`/${photo}`}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 90vw, 55vw"
                    className={`object-cover transition-transform duration-500 group-hover:scale-105 ${imageStyle}`}
                  />
                  <span
                    className={`absolute px-3 py-1.5 text-xs ${treatmentClass}`}
                  >
                    {treatment}
                  </span>
                  <span className="absolute bottom-0 left-0 bg-foreground px-3 py-2 font-ui text-xs text-card">
                    {style}
                  </span>
                </div>
                <h3 className="mt-4 flex items-center justify-between gap-4">
                  {title}
                  <ArrowUpRight
                    className="size-5 shrink-0 text-primary"
                    aria-hidden
                  />
                </h3>
                <p className="mt-2 text-card/75">{body}</p>
              </Link>
            ),
          )}
        </div>
      </div>
    </section>
  );
}
