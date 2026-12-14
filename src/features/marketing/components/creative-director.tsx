import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fitnessWeek } from "../fitness-examples";

export function CreativeDirector() {
  return (
    <section
      className="bg-secondary py-16 md:py-24"
      aria-labelledby="director-title"
    >
      <div className="wrap">
        <p className="kicker">One fitness creator’s week</p>
        <h2 id="director-title" className="mt-5">
          What can I post today?
        </h2>
        <Tabs
          defaultValue="Monday"
          orientation="vertical"
          className="director-layout mt-9 md:mt-12"
        >
          <TabsList
            aria-label="What can you film today?"
            className="director-tabs h-auto w-full items-stretch bg-transparent p-0"
          >
            {fitnessWeek.map(({ day, prompt }) => (
              <TabsTrigger
                key={day}
                value={day}
                className="director-trigger justify-between gap-3 text-left whitespace-normal"
              >
                {prompt}
                <ArrowRight className="size-4 shrink-0" aria-hidden />
              </TabsTrigger>
            ))}
          </TabsList>
          {fitnessWeek.map(
            ({ day, title, hook, shots, photo, sample, format }) => (
              <TabsContent
                value={day}
                key={day}
                className="min-w-0 border bg-card p-5 md:p-7"
              >
                <p className="kicker">
                  {day} · {format}
                </p>
                <h3 className="mt-4 text-[clamp(1.75rem,3vw,2.75rem)]">
                  {title}
                </h3>
                <p className="mt-3 font-semibold">{hook}</p>
                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <ol
                    className="list-decimal space-y-3 pl-5 text-sm"
                    aria-label="What to film"
                  >
                    {shots.map((shot) => (
                      <li key={shot}>{shot}</li>
                    ))}
                  </ol>
                  <figure className="relative aspect-[16/10] overflow-hidden bg-secondary">
                    <Image
                      src={photo}
                      fill
                      sizes="(max-width: 767px) 80vw, 350px"
                      className="object-cover"
                      alt=""
                    />
                    <figcaption className="absolute inset-x-0 bottom-0 bg-foreground/90 px-3 py-2 font-ui text-xs text-card">
                      {sample}
                    </figcaption>
                  </figure>
                </div>
                <Button className="mt-5" asChild>
                  <Link
                    href={
                      day === "Monday"
                        ? "#the-edit"
                        : day === "Tuesday"
                          ? "/use-case#spoken-tip"
                          : "/use-case#existing-clips"
                    }
                  >
                    {day === "Monday"
                      ? "Watch the fitness demo"
                      : "See a complete example"}
                    <ArrowRight />
                  </Link>
                </Button>
              </TabsContent>
            ),
          )}
        </Tabs>
      </div>
    </section>
  );
}
