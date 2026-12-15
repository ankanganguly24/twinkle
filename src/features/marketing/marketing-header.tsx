"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu } from "lucide-react";
import { Brand } from "@/components/brand";
import { useAccountStatus } from "@/features/account/use-account-status";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
const links = [
  ["Home", "/"],
  ["Use Case", "/use-case"],
  ["Pricing", "/pricing"],
];
export function MarketingHeader() {
  const path = usePathname();
  const status = useAccountStatus();
  const signedIn = status === "signed-in";
  return (
    <header className="wrap marketing-nav border-b border-foreground/25">
      <Brand />
      <nav
        aria-label="Main navigation"
        className="hidden md:flex gap-10 font-ui text-sm font-medium"
      >
        {links.map(([text, url]) => (
          <Link
            key={url}
            aria-current={path === url ? "page" : undefined}
            className="flex items-center gap-2 hover:underline aria-[current=page]:before:size-1.5 aria-[current=page]:before:bg-primary"
            href={url}
          >
            {text}
          </Link>
        ))}
      </nav>
      <div className="flex gap-3 items-center">
        {!signedIn && <Link
          className="hidden sm:block font-ui font-medium text-sm mr-3"
          href="/login"
        >
          Log in
        </Link>}
        <Button asChild className="max-sm:px-3">
          <Link href={signedIn ? "/dashboard" : "/signup"}>
            {signedIn ? "Open studio" : "Get started"} <ArrowUpRight />
          </Link>
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button
              className="size-11 md:hidden"
              size="icon"
              variant="ghost"
              aria-label="Open menu"
            >
              <Menu />
            </Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Menu</DialogTitle>
            {[...links, ...(signedIn ? [["Open studio", "/dashboard"]] : [["Log in", "/login"]])].map(([text, url]) => (
              <DialogClose asChild key={url}>
                <Link className="py-2" href={url}>
                  {text}
                </Link>
              </DialogClose>
            ))}
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}
