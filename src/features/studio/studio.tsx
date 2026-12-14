"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Clapperboard, UserRound, LogOut, CreditCard } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Selection } from "@/features/pricing/selection";
import type { Profile } from "@/features/account/profile";
import { direction } from "./direction";
import { Preview } from "./preview";
export function Studio({
  profile,
  guest,
  logout,
}: {
  profile: Profile;
  guest: boolean;
  logout: () => Promise<void>;
}) {
  const [silent, setSilent] = useState(profile.format === "Silent vlog");
  const [tab, setTab] = useState("shoot");
  const [requestedIdea, setRequestedIdea] = useState(0);
  useEffect(() => {
    if (!requestedIdea) return;
    const frame = requestAnimationFrame(() => {
      const heading = document.getElementById("studio-shot-list");
      heading?.scrollIntoView({ block: "nearest" });
      heading?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [requestedIdea]);
  return (
    <main className="min-h-svh bg-background">
      <header className="h-20 px-5 md:px-9 flex items-center justify-between bg-card border-b">
        <Brand />
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline">
            {guest ? "Guest studio" : "My studio"}
          </span>
          <Button variant="outline" asChild>
            <Link href="/pricing">Pricing</Link>
          </Button>
          <Button variant="ghost" aria-label="Log out" onClick={logout}>
            <LogOut />
          </Button>
        </div>
      </header>
      <div className="grid lg:grid-cols-[480px_1fr] min-h-[calc(100svh-5rem)]">
        <Tabs
          value={tab}
          onValueChange={setTab}
          orientation="vertical"
          className="bg-card border-r gap-0"
        >
          <TabsList className="h-full w-20 flex-col justify-start px-0 py-6 bg-card border-r">
            {(
              [
                [Clapperboard, "Shoot"],
                [UserRound, "Profile"],
                [CreditCard, "Plan"],
              ] as const
            ).map(([Icon, title]) => (
              <TabsTrigger
                key={String(title)}
                value={String(title).toLowerCase()}
                className="flex-none flex-col w-full h-20 text-xs text-foreground data-[state=active]:bg-secondary data-[state=active]:shadow-none data-[state=active]:border-l-primary"
              >
                <Icon className="size-5" />
                {String(title)}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex-1 min-w-0 px-5 py-9 md:p-9 break-words">
            <div className="kicker">{profile.niche} studio</div>
            <h1 className="text-4xl mt-4 mb-8">Hi, {profile.name}</h1>
            <TabsContent value="shoot">
              <h2 className="text-2xl" id="studio-shot-list" tabIndex={-1}>
                Your shot list
              </h2>
              <label className="flex justify-between items-center py-5 border-b text-sm font-ui">
                No talking today
                <Switch checked={silent} onCheckedChange={setSilent} />
              </label>
              <ol>
                {direction(profile, silent).map(([time, cue]) => (
                  <li className="py-4 border-b" key={time}>
                    <b className="text-sm">{time}</b>
                    <p className="mt-1">{cue}</p>
                  </li>
                ))}
              </ol>
              <p className="mt-6 text-sm">
                Suggested {silent ? "silent" : "spoken"} sequence ·{" "}
                {profile.language} captions
              </p>
            </TabsContent>
            <TabsContent value="profile">
              <h2 className="text-2xl mb-5">Creator profile</h2>
              <p>
                {profile.niche} · {profile.format}
              </p>
              <p>{profile.language} captions</p>
              {guest && (
                <p className="my-3">Guest details last only in this tab.</p>
              )}
              <Button className="mt-6" asChild>
                <Link href="/onboarding">Edit profile</Link>
              </Button>
            </TabsContent>
            <TabsContent value="plan">
              <h2 className="text-2xl mb-4">Your plan</h2>
              <Selection />
            </TabsContent>
          </div>
        </Tabs>
        <section className="order-first flex justify-center items-start p-6 bg-border/50 lg:order-none">
          <Preview
            onFindIdea={() => {
              setTab("shoot");
              setRequestedIdea((count) => count + 1);
            }}
          />
        </section>
      </div>
    </main>
  );
}
