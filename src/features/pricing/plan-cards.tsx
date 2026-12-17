import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { formatPrice, hdExportTokens, launchOffer, packId, packPrice, packs, starterTokens, type PackId } from "./offers";

export function PlanCards({ discounted = false, freeAction, packAction }: {
  discounted?: boolean;
  freeAction?: ReactNode;
  packAction?: (id: PackId) => ReactNode;
}) {
  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-3">
      <article className="flex flex-col gap-4 border bg-card p-6">
        <h2 className="text-2xl">Free</h2>
        <p className="min-h-12 text-muted-foreground">Make and download your first short.</p>
        <p className="font-ui text-4xl font-semibold">{formatPrice(0)}</p>
        <ul className="grid gap-3 border-t py-4 text-sm">
          {["Ideas, editor and captions", "720p MP4 export", `${starterTokens} starter tokens for one 1080p edit`].map((item) =>
            <li className="flex items-start gap-2" key={item}><Check aria-hidden className="size-4 shrink-0" />{item}</li>)}
        </ul>
        {freeAction}
      </article>
      {packId.options.map((id) => {
        const pack = packs[id];
        const amount = packPrice(pack.rupees, discounted);
        const exports = pack.tokens / hdExportTokens;
        return (
          <article key={id} className={`flex flex-col gap-4 border bg-card p-6 ${id === "creator" ? "border-primary" : ""}`}>
            <h2 className="text-2xl">{pack.name}</h2>
            <p className="min-h-12 text-muted-foreground">{pack.summary}</p>
            <div>
              <p className="font-ui text-4xl font-semibold">{formatPrice(amount)}</p>
              {discounted && <p className="text-sm text-muted-foreground">Pack price {formatPrice(pack.rupees)} · {launchOffer.percent}% welcome discount</p>}
              <p className="text-sm text-muted-foreground">One-time price when sales open</p>
            </div>
            <ul className="grid gap-3 border-t py-4 text-sm">
              <li>{pack.tokens} tokens · {exports} edits in 1080p</li>
              <li>{formatPrice(amount / exports)} per 1080p edit</li>
              <li>No subscription or automatic renewal</li>
            </ul>
            {packAction?.(id)}
          </article>
        );
      })}
    </div>
  );
}
