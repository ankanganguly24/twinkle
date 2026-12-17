import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioAction } from "@/features/marketing/studio-action";
import { PlanCards } from "./plan-cards";
import { hdExportTokens, starterTokens } from "./offers";

export function Plans({ standalone = false }: { standalone?: boolean }) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <section id="pricing" aria-labelledby="plans-title" className="bg-secondary py-16 md:py-24">
      <div className="wrap">
        <Heading id="plans-title" className="max-w-3xl">Make your first short free.</Heading>
        <p className="mt-4 max-w-2xl text-lg">
          Find an idea, edit a take and download a 720p MP4. Your first {starterTokens} tokens unlock 1080p on one saved edit.
        </p>
        {standalone ? (
          <>
            <PlanCards freeAction={<StudioAction className="mt-auto self-start" />} />
            <p className="mt-6 max-w-2xl text-sm text-muted-foreground">
              A 1080p MP4 unlock costs {hdExportTokens} tokens per saved edit. Export that same version again without spending more tokens.
            </p>
          </>
        ) : (
          <div className="mt-6 flex flex-wrap gap-3">
            <StudioAction />
            <Button asChild variant="outline"><Link href="/pricing">Compare plans <ArrowRight /></Link></Button>
          </div>
        )}
      </div>
    </section>
  );
}
