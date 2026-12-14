import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
const stories = [
  ["Travel vlogs", "alps.png", "Make a weekend away feel like a story."],
  ["Fitness tips", "fitness.jpg", "Let your voice guide the demonstration."],
  ["Daily life", "city.jpg", "Film a quiet moment without saying a word."],
];
export function Stories() {
  return (
    <section className="bg-foreground text-card py-16 md:py-24">
      <div className="wrap">
        <div className="kicker mb-6">Use cases</div>
        <h2>
          Your footage. Your voice.
          <br />A cut that feels like you.
        </h2>
        <div className="grid md:grid-cols-3 gap-7 mt-12">
          {stories.map(([title, photo, body]) => (
            <Link key={photo} href="/use-case#guide" className="group">
              <div className="overflow-hidden relative aspect-[5/4]">
                <Image
                  src={"/" + photo}
                  alt=""
                  fill
                  sizes="(max-width:768px) 90vw, 360px"
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <h3 className="mt-5 flex justify-between">
                {title}
                <ArrowUpRight />
              </h3>
              <p className="mt-2 text-card/75">{body}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
