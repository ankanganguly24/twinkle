"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight, BadgeHelp, ChevronDown, ChevronRight, Clapperboard, Flame, FolderKanban, Home,
  Lightbulb, LogOut, Menu, UserRound, X,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import type { Profile } from "@/features/account/profile";
import { ProfilePage } from "@/features/account/profile-page";
import { Discovery } from "./discovery";
import { EditorPage } from "./editor-page";
import { TodayPlanner } from "./today-planner";
import { Projects } from "./projects";
import { useDashboard, lastSevenDays, type DashboardScreen } from "./dashboard-state";

const navGroups = [
  { title: "Create", items: [{ screen: "home", label: "Today", href: "/dashboard", icon: Home }, { screen: "editor", label: "Editor", href: "/dashboard/editor", icon: Clapperboard }] },
  { title: "Your studio", items: [{ screen: "projects", label: "Projects", href: "/dashboard/projects", icon: FolderKanban }, { screen: "ideas", label: "Ideas & inspirations", href: "/dashboard/ideas", icon: Lightbulb }] },
  { title: "Account", items: [{ screen: "help", label: "Help & support", href: "/dashboard/help", icon: BadgeHelp }, { screen: "profile", label: "Profile", href: "/dashboard/profile", icon: UserRound }] },
] as const;

const routeInfo: Record<DashboardScreen, { title: string; eyebrow: string }> = {
  home: { title: "Today", eyebrow: "Your creator workspace" },
  editor: { title: "Editor", eyebrow: "Make something worth sharing" },
  "project-drafts": { title: "Saved drafts", eyebrow: "Projects" },
  "project-archived": { title: "Archived", eyebrow: "Projects" },
  "project-media": { title: "Media and processing", eyebrow: "Projects" },
  ideas: { title: "Ideas & inspirations", eyebrow: "A little help with what to make" },
  help: { title: "Help & support", eyebrow: "Answers for your next step" },
  profile: { title: "Profile", eyebrow: "Your creator setup" },
};

function PageHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="font-ui text-xs font-bold uppercase tracking-[.16em] text-foreground/55">{eyebrow}</p><h1 className="mt-2 text-4xl md:text-5xl">{title}</h1></div>{children}</div>;
}

function StreakCard({ publishedCount }: { publishedCount: number }) {
  const { activity } = useDashboard();
  const days = lastSevenDays(activity);
  const current = activity?.currentStreak ?? 0;
  return <section className="border bg-card p-5" aria-labelledby="streak-title">
    <div className="flex items-center justify-between gap-2"><h2 id="streak-title" className="text-xl">Check-ins</h2><Flame className="size-5 text-primary" /></div>
    <p className="mt-2 text-sm"><strong>{current} {current === 1 ? "day" : "days"}</strong> in your current streak</p>
    <div className="mt-3 grid grid-cols-7 gap-1">{days.map(day => <div key={day.key} className="text-center"><div className={`h-5 border ${day.checkedIn ? "border-primary bg-primary" : "border-dashed bg-background"}`} aria-label={`${day.label}: ${day.checkedIn ? "checked in" : "no check-in"}`}/><span className="mt-1 block text-xs text-muted-foreground">{day.label}</span></div>)}</div>
    <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Personal best {activity?.bestStreak ?? 0} days · {publishedCount}/30 posts marked published</p>
  </section>;
}

function HelpPage() {
  const questions = [{ q: "Where do my recordings go?", a: "Recordings and uploads stay in this browser session. They are not sent to Twinkle or stored in cloud storage." }, { q: "What should I record first?", a: "Start with one fitness cue you use yourself. Today gives you a three-shot plan you can film in a few minutes." }, { q: "Why can’t I see an automatic export?", a: "The current workspace helps you plan and preview locally. Automatic editing and MP4 export are not enabled yet." }, { q: "What happens if I leave this page?", a: "Your project files are held in memory for this session. Download or keep your source clips on your device before closing the browser." }];
  return <div className="mx-auto max-w-5xl"><PageHeading eyebrow="We can help you get unstuck" title="Help & support"/><div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]"><section className="rounded-2xl border bg-card p-5 md:p-7"><h2 className="text-xl font-semibold">Common questions</h2><div className="mt-3 divide-y">{questions.map(item => <details key={item.q} className="py-4"><summary className="cursor-pointer font-semibold">{item.q}</summary><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.a}</p></details>)}</div></section><div className="grid content-start gap-5"><section className="rounded-2xl bg-secondary p-6 text-foreground"><span className="grid size-10 place-items-center rounded-xl bg-card"><BadgeHelp /></span><h2 className="mt-4 text-2xl">A good first take is a real take.</h2><p className="mt-2 text-sm text-foreground/70">Keep it short, put your phone where your whole movement is visible, and let one clear idea lead.</p><Link className="mt-5 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4" href="/dashboard">Back to Today <ArrowRight className="size-4"/></Link></section><section className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Your media & privacy</h2><p className="mt-2 text-sm text-muted-foreground">Files are kept in this browser session. Twinkle will ask before any cloud editing or saving is added.</p><Link className="mt-4 inline-flex text-sm font-semibold underline underline-offset-4" href="/dashboard/projects">Read project storage details</Link></section></div></div></div>;
}

export function Studio({ profile, logout, screen = "home", referenceId, onUpdateProfile }: { profile: Profile; logout: () => Promise<void>; screen?: DashboardScreen; referenceId?: string; onUpdateProfile: (profile: Profile) => Promise<Profile> }) {
  const pathname = usePathname(); const router = useRouter(); const { draft, recordDailyLogin, publishedCount } = useDashboard();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [projectsMenuOpen, setProjectsMenuOpen] = useState<boolean | null>(null);
  const projectsExpanded = projectsMenuOpen ?? pathname.startsWith("/dashboard/projects");
  function openProject(projectId?: string) {
    router.push(projectId ? "/dashboard/editor?project=" + encodeURIComponent(projectId) : "/dashboard/editor");
  }
  const content = routeInfo[screen];
  useEffect(() => { recordDailyLogin(); }, [recordDailyLogin]);
  return <div className="min-h-svh bg-background text-foreground">
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur"><div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6"><div className="flex items-center gap-3"><button className="grid size-10 place-items-center rounded-xl border md:hidden" aria-label={mobileOpen ? "Close navigation" : "Open navigation"} onClick={() => setMobileOpen(!mobileOpen)}>{mobileOpen ? <X className="size-5"/> : <Menu className="size-5"/>}</button><Brand/><span className="hidden border-l pl-3 text-sm text-muted-foreground sm:inline">Creator studio</span></div><div className="flex items-center gap-3"><Link href="/dashboard/profile" className="grid size-9 place-items-center rounded-xl bg-secondary font-semibold" aria-label="Open profile">{profile.name.slice(0,1).toUpperCase()}</Link><Button variant="ghost" size="icon" aria-label="Log out" onClick={logout}><LogOut className="size-4"/></Button></div></div></header>
    <div className="mx-auto grid min-h-[calc(100svh-4rem)] max-w-[1600px] md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className={`fixed inset-x-0 top-16 z-20 max-h-[calc(100svh-4rem)] overflow-auto border-b bg-background p-4 md:sticky md:top-16 md:block md:h-[calc(100svh-4rem)] md:border-b-0 md:border-r ${mobileOpen ? "block" : "hidden"}`}>{navGroups.map(group => <div key={group.title} className="mb-5"><p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-muted-foreground">{group.title}</p><nav className="grid gap-1">{group.items.map(item => { const active = item.screen === "home" ? pathname === item.href : pathname.startsWith(item.href); const Icon = item.icon; if (item.screen === "projects") return <div key={item.screen}><button type="button" aria-expanded={projectsExpanded} aria-controls="projects-subnav" onClick={() => setProjectsMenuOpen(open => !open)} className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors ${active ? "bg-primary/15 text-foreground" : "text-foreground/65 hover:bg-secondary hover:text-foreground"}`}><Icon className={`size-4 ${active ? "text-primary" : ""}`}/>{item.label}{projectsExpanded ? <ChevronDown className="ml-auto size-4"/> : <ChevronRight className="ml-auto size-4"/>}</button>{projectsExpanded && <div id="projects-subnav" className="ml-5 mt-1 grid gap-1 border-l pl-3"><Link href="/dashboard/projects/drafts" onClick={() => setMobileOpen(false)} aria-current={pathname === "/dashboard/projects/drafts" ? "page" : undefined} className={`flex min-h-10 items-center rounded-lg px-3 text-sm ${pathname === "/dashboard/projects/drafts" ? "bg-secondary font-semibold text-foreground" : "text-foreground/65 hover:bg-secondary hover:text-foreground"}`}>Saved drafts</Link><Link href="/dashboard/projects/media" onClick={() => setMobileOpen(false)} aria-current={pathname === "/dashboard/projects/media" ? "page" : undefined} className={`flex min-h-10 items-center rounded-lg px-3 text-sm ${pathname === "/dashboard/projects/media" ? "bg-secondary font-semibold text-foreground" : "text-foreground/65 hover:bg-secondary hover:text-foreground"}`}>Media and processing</Link><Link href="/dashboard/projects/archived" onClick={() => setMobileOpen(false)} aria-current={pathname === "/dashboard/projects/archived" ? "page" : undefined} className={`flex min-h-10 items-center rounded-lg px-3 text-sm ${pathname === "/dashboard/projects/archived" ? "bg-secondary font-semibold text-foreground" : "text-foreground/65 hover:bg-secondary hover:text-foreground"}`}>Archived</Link></div>}</div>; return <Link key={item.screen} href={item.href} onClick={() => setMobileOpen(false)} aria-current={active ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "bg-primary/15 text-foreground" : "text-foreground/65 hover:bg-secondary hover:text-foreground"}`}><Icon className={`size-4 ${active ? "text-primary" : ""}`}/>{item.label}{active && <span className="ml-auto size-1.5 rounded-full bg-primary"/>}</Link>; })}</nav></div>)}</aside>
      <main className="min-w-0 px-4 py-6 pb-24 sm:px-6 md:px-8 md:py-8 md:pb-8">{screen !== "editor" && screen !== "project-drafts" && screen !== "project-media" && screen !== "project-archived" && <div className="mb-6"><p className="text-xs text-muted-foreground">{content.eyebrow}</p><p className="mt-1 text-sm font-semibold">{content.title}</p></div>}{screen === "home" && <TodayPlanner profile={profile} streak={<StreakCard publishedCount={publishedCount}/>} />}{screen === "editor" && <EditorPage profile={profile}/>}{screen === "project-drafts" && <Projects view="drafts" draft={draft} onContinue={openProject} onToday={() => router.push("/dashboard")} />}{screen === "project-archived" && <Projects view="archived" draft={draft} onContinue={openProject} onToday={() => router.push("/dashboard")} />}{screen === "project-media" && <Projects view="media" draft={draft} onContinue={openProject} onToday={() => router.push("/dashboard")} />}{screen === "ideas" && <Discovery profile={profile} referenceId={referenceId}/>}{screen === "help" && <HelpPage/>}{screen === "profile" && <ProfilePage profile={profile} onSave={onUpdateProfile}/>}<footer className="mt-10 flex flex-wrap justify-between gap-3 border-t pt-5 text-xs text-muted-foreground"><span>Twinkle · make a little something today.</span><Link href="/pricing" className="underline underline-offset-4">Plans</Link></footer></main>
    </div>
    <nav aria-label="Quick navigation" className="fixed inset-x-3 bottom-3 z-20 grid grid-cols-4 rounded-2xl border bg-background/95 p-1.5 shadow-lg backdrop-blur md:hidden">{[navGroups[0].items[0], navGroups[0].items[1], navGroups[1].items[0], navGroups[1].items[1]].map(item => { const Icon = item.icon; const active = item.screen === "home" ? pathname === item.href : pathname.startsWith(item.href); const href = item.screen === "projects" ? "/dashboard/projects/drafts" : item.href; return <Link key={item.screen} href={href} aria-current={active ? "page" : undefined} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-semibold ${active ? "bg-primary/15 text-foreground" : "text-muted-foreground"}`}><Icon className="size-4"/>{item.screen === "ideas" ? "Ideas" : item.label}</Link>; })}</nav>
  </div>;
}
