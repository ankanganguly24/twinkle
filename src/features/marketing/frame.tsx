"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu } from "lucide-react";
import { Brand } from "@/components/brand";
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
export function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="paper">
      <header className="wrap flex items-center justify-between h-20 md:h-24 border-b border-foreground/30">
        <Brand />
        <nav className="hidden md:flex gap-10 font-ui text-sm font-medium">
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
          <Link
            className="hidden sm:block font-ui font-medium text-sm mr-3"
            href="/login"
          >
            Log in
          </Link>
          <Button asChild className="max-sm:px-3">
            <Link href="/signup">
              Get started <ArrowUpRight />
            </Link>
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button
                className="md:hidden"
                size="icon"
                variant="ghost"
                aria-label="Open menu"
              >
                <Menu />
              </Button>
            </DialogTrigger>
            <DialogContent aria-describedby={undefined}>
              <DialogTitle>Menu</DialogTitle>
              {[...links, ["Log in", "/login"]].map(([text, url]) => (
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
      <main>{children}</main>
      <footer className="bg-foreground text-card">
        <div className="wrap flex items-center flex-wrap justify-between gap-6 border-t border-card/25 py-10">
          <Brand />
          <div className="flex gap-6 text-sm">
            <Link href="/tools">Tools</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/login">Log in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
