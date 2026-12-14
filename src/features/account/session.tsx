"use client";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { auth, configured, readProfile, saveProfile } from "./firebase";
import { type Profile, profileSchema } from "./profile";
import { Onboarding } from "./onboarding";
import { Studio } from "@/features/studio/studio";
import { Button } from "@/components/ui/button";
import type { DashboardScreen } from "@/features/studio/dashboard-state";
import type { Profile as CreatorProfile } from "./profile";
type Session = { uid: string | null; profile: Profile | null };
export function SessionPage({ setup = false, screen = "home" }: { setup?: boolean; screen?: DashboardScreen }) {
  const router = useRouter();
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let current = 0;
    function accept(value: Session) {
      if (!value.profile && !setup) {
        router.replace("/onboarding");
        return;
      }
      setSession(value);
    }
    if (sessionStorage.getItem("twinkle.guest") === "yes") {
      try {
        const stored = sessionStorage.getItem("twinkle.profile");
        accept({
          uid: null,
          profile: stored ? profileSchema.parse(JSON.parse(stored)) : null,
        });
      } catch {
        sessionStorage.removeItem("twinkle.profile");
        router.replace("/signup");
      }
      return;
    }
    if (!configured) {
      router.replace("/login");
      return;
    }
    const unsubscribe = onAuthStateChanged(auth(), async (user) => {
      const token = ++current;
      setSession(undefined);
      if (!user) {
        router.replace("/login");
        return;
      }
      try {
        const profile = await readProfile(user.uid);
        if (token === current) accept({ uid: user.uid, profile });
      } catch {
        if (token === current) setError(true);
      }
    });
    return () => {
      current++;
      unsubscribe();
    };
  }, [router, setup]);
  async function logout() {
    if (configured) await signOut(auth());
    for (const key of ["twinkle.profile", "twinkle.guest", "twinkle.selection"])
      sessionStorage.removeItem(key);
    router.replace("/");
  }
  if (error)
    return (
      <main className="wrap py-28">
        <p>
          We couldn’t load this profile. Check your connection or Firestore
          access.
        </p>
        <Button onClick={() => window.location.reload()}>Retry</Button>{" "}
        <Button variant="outline" onClick={logout}>
          Log out
        </Button>
      </main>
    );
  if (!session)
    return (
      <p className="wrap py-28" role="status">
        Opening Twinkle…
      </p>
    );
  async function finish(profile: Profile) {
    if (!session) throw Error();
    if (session.uid) await saveProfile(session.uid, profile);
    else sessionStorage.setItem("twinkle.profile", JSON.stringify(profile));
    router.replace("/dashboard");
  }
  async function updateProfile(profile: CreatorProfile) {
    if (!session) throw Error("No active session");
    if (session.uid) await saveProfile(session.uid, profile);
    else sessionStorage.setItem("twinkle.profile", JSON.stringify(profile));
    setSession({ ...session, profile });
  }
  if (setup || !session.profile)
    return (
      <Onboarding initial={session.profile} finish={finish} logout={logout} />
    );
  return (
    <Studio profile={session.profile} logout={logout} screen={screen} onUpdateProfile={updateProfile} />
  );
}
