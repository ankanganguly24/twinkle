"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { formatPrice, hdExportTokens, packId, packs } from "./offers";

export const loginUpgradeKey = "twinkle.login-upgrade";

export function LoginUpgradeDialog({ uid }: { uid: string }) {
  // The authenticated studio mounts on the client after the profile is ready.
  const [open, setOpen] = useState(() => sessionStorage.getItem(loginUpgradeKey) === uid);

  useEffect(() => {
    if (sessionStorage.getItem(loginUpgradeKey) === uid) sessionStorage.removeItem(loginUpgradeKey);
  }, [uid]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader className="pr-6">
          <DialogTitle>Want more 1080p exports?</DialogTitle>
          <DialogDescription>Keep making and exporting videos at 720p for free, or choose a one-time token pack for higher-resolution edits.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y border bg-card px-4 text-sm">
          {packId.options.map(id => {
            const pack = packs[id];
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <div>
                  <p className="font-semibold">{pack.name}</p>
                  <p className="text-muted-foreground">{pack.tokens} tokens · {pack.tokens / hdExportTokens} edits in 1080p</p>
                </div>
                <p className="font-semibold">{formatPrice(pack.rupees)}</p>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-muted-foreground">Save your preferred pack for when sales open.</p>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Continue free</Button></DialogClose>
          <DialogClose asChild><Button asChild><Link href="/dashboard/plans">View upgrade options</Link></Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
