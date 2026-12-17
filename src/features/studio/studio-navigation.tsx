"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeHelp, ChevronDown, Clapperboard, FolderKanban, Home, Lightbulb, LogOut, Menu, Search, UserRound, Wallet, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const destinations = [
  { label: "Today", href: "/dashboard", icon: Home },
  { label: "Editor", href: "/dashboard/editor", icon: Clapperboard },
  { label: "Projects", href: "/dashboard/projects", icon: FolderKanban },
  { label: "Ideas & inspirations", href: "/dashboard/ideas", icon: Lightbulb },
  { label: "Help & support", href: "/dashboard/help", icon: BadgeHelp },
  { label: "Profile", href: "/dashboard/profile", icon: UserRound },
  { label: "Plans and tokens", href: "/dashboard/plans", icon: Wallet },
] as const;
const projectPages = [
  { label: "Saved drafts", href: "/dashboard/projects/drafts" },
  { label: "Media and processing", href: "/dashboard/projects/media" },
  { label: "Archived", href: "/dashboard/projects/archived" },
] as const;

export function StudioNavigation({ name, logout }: { name: string; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const isActive = (href: string) => href === "/dashboard" ? pathname === href : pathname.startsWith(href);
  const account = <Link href="/dashboard/profile" aria-label="Open profile" onClick={() => setMobileOpen(false)} className="flex min-w-0 items-center gap-3">
    <span className="grid size-9 shrink-0 place-items-center border bg-secondary text-sm font-bold">{name.slice(0, 1).toUpperCase()}</span>
    <span className="hidden min-w-0 md:block"><span className="block truncate text-sm font-semibold">{name}</span><span className="block text-xs text-muted-foreground">Creator profile</span></span>
  </Link>;
  const signOut = <Button type="button" variant="ghost" size="icon" aria-label="Log out" onClick={logout}><LogOut className="size-4" /></Button>;

  return <>
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-card px-4 md:hidden">
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" size="icon" aria-label={mobileOpen ? "Close navigation" : "Open navigation"} aria-controls="studio-nav" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? <X /> : <Menu />}
        </Button>
        <Brand href="/dashboard" />
      </div>
      <div className="flex items-center gap-2">{account}{signOut}</div>
    </header>
    <aside id="studio-nav" className={`fixed inset-x-0 top-16 z-20 max-h-[calc(100svh-4rem)] overflow-y-auto border-b bg-card md:sticky md:top-0 md:flex md:h-svh md:max-h-none md:flex-col md:border-r md:border-b-0 ${mobileOpen ? "block" : "hidden"}`}>
      <div className="hidden px-5 pt-7 md:block"><Brand href="/dashboard" /></div>
      <div className="p-4 md:px-5 md:pt-7">
        <label className="relative block">
          <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" aria-hidden />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 pl-9" placeholder="Find a page" aria-label="Find a dashboard page" />
        </label>
      </div>
      <nav aria-label="Studio navigation" className="flex flex-1 flex-col gap-1 px-4 pb-4">
        {destinations.map(({ label, href, icon: Icon }, index) => {
          const active = isActive(href);
          const classes = `flex min-h-11 w-full items-center gap-3 border-l-2 px-3 text-left text-sm font-semibold ${active ? "border-primary bg-primary/10" : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"}`;
          if (href === "/dashboard/projects") {
            const pages = projectPages.filter(page => !term || label.toLowerCase().includes(term) || page.label.toLowerCase().includes(term));
            if (!pages.length && !label.toLowerCase().includes(term)) return null;
            const open = Boolean(term) || (expanded ?? active);
            return <div key={href}>
              <button type="button" className={classes} aria-expanded={open} aria-controls="project-destinations" onClick={() => { if (term) setSearch(""); setExpanded(!open); }}>
                <Icon className="size-4 shrink-0" aria-hidden />{label}<ChevronDown className={`ml-auto size-4 ${open ? "rotate-180" : ""}`} aria-hidden />
              </button>
              <div id="project-destinations" hidden={!open} className="ml-5 border-l pl-2">
                {pages.map(page => <Link key={page.href} href={page.href} aria-current={pathname === page.href ? "page" : undefined} onClick={() => { setMobileOpen(false); setSearch(""); }} className="flex min-h-10 items-center px-2 text-sm text-muted-foreground hover:bg-secondary aria-[current=page]:font-bold aria-[current=page]:text-foreground">{page.label}</Link>)}
              </div>
            </div>;
          }
          if (term && !label.toLowerCase().includes(term)) return null;
          return <Fragment key={href}>
            {index === 4 && !term && <hr className="mt-3 border-t md:mt-auto" />}
            <Link href={href} aria-current={active ? "page" : undefined} onClick={() => { setMobileOpen(false); setSearch(""); }} className={classes}>
              <Icon className="size-4 shrink-0" aria-hidden />{label}
            </Link>
          </Fragment>;
        })}
        {term && ![...destinations, ...projectPages].some(page => page.label.toLowerCase().includes(term)) &&
          <p role="status" className="p-3 text-sm text-muted-foreground">No matching pages.</p>}
      </nav>
      <div className="hidden items-center justify-between gap-1 border-t p-4 md:flex">{account}{signOut}</div>
    </aside>
    <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t bg-card p-1 md:hidden">
      {destinations.slice(0, 4).map(({ label, href, icon: Icon }) => <Link key={href} href={href === "/dashboard/projects" ? "/dashboard/projects/drafts" : href} onClick={() => setMobileOpen(false)} aria-current={isActive(href) ? "page" : undefined} className="flex min-h-12 flex-col items-center justify-center gap-1 text-xs font-semibold text-muted-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-foreground">
        <Icon className="size-4" aria-hidden />{href === "/dashboard/ideas" ? "Ideas" : label}
      </Link>)}
    </nav>
  </>;
}
