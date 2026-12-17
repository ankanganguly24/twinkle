"use client";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { auth, configured, saveProfile } from "./firebase";
import { accountSchema, type Profile, profileSchema } from "./profile";
import { Onboarding } from "./onboarding";
import { Studio } from "@/features/studio/studio";
import { Button } from "@/components/ui/button";
import { StudioSkeleton } from "@/features/studio/studio-skeleton";
import { LoginUpgradeDialog, loginUpgradeKey } from "@/features/pricing/login-upgrade-dialog";
type Session = { uid: string; profile: Profile | null };
export function SessionPage({
  setup = false,
  children,
}: {
  setup?: boolean;
  children?: React.ReactNode;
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
    for (const key of ["twinkle.profile", "twinkle.guest", "twinkle.selection", loginUpgradeKey])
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
          We couldn’t load your profile. Check your connection and try again.
        </p>
        <Button onClick={() => window.location.reload()}>Retry</Button>{" "}
        <Button variant="outline" onClick={logout}>
          Log out
        </Button>
        {logoutMessage}
      </main>
    );
  if (!session) return <StudioSkeleton setup={setup} />;
  async function finish(profile: Profile) {
    if (!session) throw Error();
    if (auth().currentUser?.uid !== session.uid) throw Error("No active account");
    await saveProfile(session.uid, profile);
    router.replace("/dashboard");
  }
  async function updateProfile(profile: Profile): Promise<Profile> {
    if (!session?.profile) throw Error("No active profile");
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
  return (
    <>
      {logoutMessage}
      {setup || !session.profile ? (
        <Onboarding initial={session.profile} finish={finish} logout={logout} />
      ) : (
        <Studio
          profile={session.profile}
          logout={logout}
          onUpdateProfile={updateProfile}
        >
          {children}
          <LoginUpgradeDialog key={session.uid} uid={session.uid} />
        </Studio>
      )}
    </>
  );
}
