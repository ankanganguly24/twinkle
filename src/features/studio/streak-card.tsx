"use client";

import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { auth } from "@/features/account/firebase";
import { activitySchema, lastSevenDays, type DailyActivity } from "./check-ins";

export function StreakCard() {
  const [state, setState] = useState<DailyActivity | "failed" | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function sync() {
      try {
        const user = auth().currentUser;
        if (!user) throw new Error("Sign in to check in.");
        const response = await fetch("/api/account/check-ins", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
          body: JSON.stringify({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to sync your check-in.");
        const activity = activitySchema.parse(await response.json());
        if (!controller.signal.aborted) setState(activity);
      } catch {
        if (!controller.signal.aborted) setState("failed");
      }
    }
    void sync();
    return () => controller.abort();
  }, [retry]);

  return <section className="border bg-card p-5" aria-labelledby="streak-title">
    <div className="flex items-center justify-between gap-2">
      <h2 id="streak-title" className="text-xl">Check-ins</h2>
      <Flame className="size-5 text-primary" aria-hidden />
    </div>
    {state === "failed" ? <div className="mt-3 flex flex-wrap items-center gap-2">
      <p className="text-sm text-muted-foreground" role="status">Couldn’t sync your check-in.</p>
      <Button size="sm" variant="outline" onClick={() => { setState(null); setRetry(v => v + 1); }}>Retry check-in</Button>
    </div> : state ? <>
      <p className="mt-2 text-sm"><strong>{state.currentStreak} {state.currentStreak === 1 ? "day" : "days"}</strong> in your current streak</p>
      <ul className="mt-3 grid grid-cols-7 gap-1" aria-label="Last seven days">
        {lastSevenDays(state).map(day => <li key={day.key} className="text-center">
          <span aria-hidden className={`block h-5 border ${day.checkedIn ? "border-primary bg-primary" : "border-dashed bg-background"}`} />
          <span className="mt-1 block text-xs text-muted-foreground">{day.label}<span className="sr-only">{day.checkedIn ? ", checked in" : ", no check-in"}</span></span>
        </li>)}
      </ul>
      <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Personal best {state.bestStreak} {state.bestStreak === 1 ? "day" : "days"}</p>
    </> : <p className="mt-2 text-sm text-muted-foreground" role="status">Syncing your check-in…</p>}
  </section>;
}
