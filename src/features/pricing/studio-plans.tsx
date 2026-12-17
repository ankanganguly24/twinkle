import { OfferPanel } from "./offer-panel";
import { hdExportTokens } from "./offers";

export function StudioPlans() {
  return (
    <section className="mx-auto max-w-6xl" aria-labelledby="studio-plans-title">
      <header className="border-b pb-5">
        <h1 id="studio-plans-title" className="text-3xl sm:text-4xl">Plans and tokens</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Export at 720p for free. Unlock 1080p for a saved edit with {hdExportTokens} tokens and export that revision again at no extra cost.
        </p>
      </header>
      <OfferPanel />
    </section>
  );
}
