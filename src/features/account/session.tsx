"use client";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { auth, configured, saveProfile } from "./firebase";
import { accountSchema, type Profile, profileSchema } from "./profile";
import { Onboarding } from "./onboarding";
import { Studio } from "@/features/studio/studio";
import { Button } from "@/components/ui/button";
import type { DashboardScreen } from "@/features/studio/dashboard-state";
type Session = { uid: string | null; profile: Profile | null };
export function SessionPage({
  setup = false,
  screen = "home",
  referenceId,
}: {
  setup?: boolean;
  screen?: DashboardScreen;
  referenceId?: string;
}) {
  const router = useRouter();
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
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
        const response = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        });
        if (!response.ok) throw new Error("Unable to load the account profile");
        const account = accountSchema.parse(await response.json());
        if (token === current)
          accept({ uid: account.user.uid, profile: account.profile });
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
    setLogoutError(false);
    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST" });
      if (!response.ok) throw new Error("Unable to clear the account session");
      if (configured) await signOut(auth());
    } catch {
      setLogoutError(true);
      return;
    }
    for (const key of ["twinkle.profile", "twinkle.guest", "twinkle.selection"])
      sessionStorage.removeItem(key);
    router.replace("/");
  }
  const logoutMessage = logoutError && (
    <p className="wrap py-3" role="alert">
      We couldn’t log you out. Try again.
    </p>
  );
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
        {logoutMessage}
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
  async function updateProfile(profile: Profile): Promise<Profile> {
    if (!session?.profile) throw Error("No active profile");
    if (session.uid) {
      const user = auth().currentUser;
      if (user?.uid !== session.uid) throw new Error("No active account");
      const current = session.profile;
      const changedFields = profileSchema
        .keyof()
        .options.filter(
          (field) =>
            profile[field] !== undefined && profile[field] !== current[field],
        );
      if (!changedFields.length) return current;
      const response = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${await user.getIdToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          Object.fromEntries(
            changedFields.map((field) => [field, profile[field]]),
          ),
        ),
      });
      if (!response.ok) throw new Error("Unable to update the account profile");
      const account = accountSchema.parse(await response.json());
      if (!account.profile) throw new Error("Updated profile is missing");
      setSession({ uid: account.user.uid, profile: account.profile });
      return account.profile;
    }
    sessionStorage.setItem("twinkle.profile", JSON.stringify(profile));
    setSession({ ...session, profile });
    return profile;
  }
  return (
    <>
      {logoutMessage}
      {setup || !session.profile ? (
        <Onboarding initial={session.profile} finish={finish} logout={logout} />
      ) : (
        <Studio
          profile={session.profile}
          logout={logout}
          screen={screen}
          referenceId={referenceId}
          onUpdateProfile={updateProfile}
        />
      )}
    </>
  );
}
