"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { BadgeHelp, ChevronRight, Home } from "lucide-react";
import type { Profile } from "@/features/account/profile";
import { ProfilePage } from "@/features/account/profile-page";
import { Discovery } from "./discovery";
import { EditorPage } from "./editor-page";
import { CreatorMemorySettings } from "@/features/ideas/feedback-controls";
import { CouponAvailability } from "@/features/pricing/coupon-availability";
import { StudioPlans } from "@/features/pricing/studio-plans";
import { StudioNavigation } from "./studio-navigation";
import { TodayPlanner } from "./today-planner";
import { Projects } from "./projects";
import { useDashboard, type DashboardScreen } from "./dashboard-state";

const routes = {
  "/dashboard": ["home", "Today"],
  "/dashboard/editor": ["editor", "Editor"],
  "/dashboard/projects/drafts": ["project-drafts", "Saved drafts"],
  "/dashboard/projects/archived": ["project-archived", "Archived"],
  "/dashboard/projects/media": ["project-media", "Media and processing"],
  "/dashboard/ideas": ["ideas", "Ideas & inspirations"],
  "/dashboard/plans": ["plans", "Plans and tokens"],
  "/dashboard/help": ["help", "Help & support"],
  "/dashboard/profile": ["profile", "Profile"],
} as const satisfies Record<string, readonly [DashboardScreen, string]>;

function PageHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="font-ui text-xs font-bold uppercase tracking-[.16em] text-foreground/55">{eyebrow}</p><h1 className="mt-2 text-4xl md:text-5xl">{title}</h1></div>{children}</div>;
}

function HelpPage() {
  const questions = [{ q: "Where do my recordings go?", a: "Recordings and uploads stay in this browser session. They are not sent to Twinkle or stored in cloud storage." }, { q: "What should I record first?", a: "Start with one fitness cue you use yourself. Today gives you a three-shot plan you can film in a few minutes." }, { q: "Why can’t I see an automatic export?", a: "The current workspace helps you plan and preview locally. Automatic editing and MP4 export are not enabled yet." }, { q: "What happens if I leave this page?", a: "Your project files are held in memory for this session. Download or keep your source clips on your device before closing the browser." }];
  return <div className="mx-auto max-w-5xl"><PageHeading eyebrow="We can help you get unstuck" title="Help & support"/><div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]"><section className="rounded-2xl border bg-card p-5 md:p-7"><h2 className="text-xl font-semibold">Common questions</h2><div className="mt-3 divide-y">{questions.map(item => <details key={item.q} className="py-4"><summary className="cursor-pointer font-semibold">{item.q}</summary><p className="mt-2 text-sm leading-6 text-muted-foreground">{item.a}</p></details>)}</div></section><div className="grid content-start gap-5"><section className="rounded-2xl bg-secondary p-6 text-foreground"><span className="grid size-10 place-items-center rounded-xl bg-card"><BadgeHelp /></span><h2 className="mt-4 text-2xl">A good first take is a real take.</h2><p className="mt-2 text-sm text-foreground/70">Keep it short, put your phone where your whole movement is visible, and let one clear idea lead.</p></section><section className="rounded-2xl border bg-card p-5"><h2 className="font-semibold">Your media & privacy</h2><p className="mt-2 text-sm text-muted-foreground">Files are kept in this browser session. Twinkle will ask before any cloud editing or saving is added.</p><Link className="mt-4 inline-flex text-sm font-semibold underline underline-offset-4" href="/dashboard/projects">Read project storage details</Link></section></div></div></div>;
}

export function Studio({ profile, logout, onUpdateProfile, children }: {
  profile: Profile;
  logout: () => Promise<void>;
  onUpdateProfile: (profile: Profile) => Promise<Profile>;
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { reference } = useParams<{ reference?: string }>();
  const route = reference ? routes["/dashboard/ideas"] : Object.entries(routes).find(([path]) => pathname === path)?.[1];
  const [screen, title] = route ?? [];
  const router = useRouter();
  const { draft } = useDashboard();
  function openProject(projectId?: string) {
    router.push(projectId ? "/dashboard/editor?project=" + encodeURIComponent(projectId) : "/dashboard/editor");
  }
  return (
    <div className="min-h-svh bg-studio text-foreground">
      <a href="#studio-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:p-3">Skip to studio content</a>
      <div className="grid min-h-svh max-w-[1600px] bg-studio md:grid-cols-[224px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)]">
        <StudioNavigation name={profile.name} logout={logout} />
        <main id="studio-content" tabIndex={-1} className="min-w-0 px-4 pt-5 pb-20 sm:px-6 md:px-7 md:py-7 xl:px-9">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
            <Link href="/dashboard" aria-label="Studio home" className="inline-flex items-center gap-2 hover:text-foreground"><Home className="size-4" aria-hidden /> Studio</Link>
            <ChevronRight className="size-3" aria-hidden />
            <span aria-current="page" className="font-semibold text-foreground">{title}</span>
          </nav>
          <CouponAvailability />
          </div>
          {screen === "home" && <TodayPlanner profile={profile} />}
          {screen === "editor" && <Suspense fallback={<p role="status">Opening editor…</p>}><EditorPage profile={profile} /></Suspense>}
          {screen === "project-drafts" && <Projects view="drafts" draft={draft} onContinue={openProject} />}
          {screen === "project-archived" && <Projects view="archived" draft={draft} onContinue={openProject} />}
          {screen === "project-media" && <Projects view="media" draft={draft} onContinue={openProject} />}
          {screen === "ideas" && <Discovery profile={profile} key={reference ?? "search"} referenceId={reference} />}
          {screen === "plans" && <StudioPlans />}
          {screen === "help" && <HelpPage />}
          {screen === "profile" && <div className="mx-auto max-w-5xl"><ProfilePage profile={profile} onSave={onUpdateProfile} /><CreatorMemorySettings /></div>}
          {children}
        </main>
      </div>
    </div>
  );
}
