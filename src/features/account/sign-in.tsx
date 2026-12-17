"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toaster";
import { loginUpgradeKey } from "@/features/pricing/login-upgrade-dialog";
import { auth, configured } from "./firebase";
function signInError(error: unknown, mode: "login" | "signup" | "reset") {
  const code = typeof error === "object" && error !== null && "code" in error
    ? error.code : undefined;

  switch (code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return mode === "reset"
        ? "Check your inbox for a reset link if the account exists."
        : "Email or password doesn’t match. Check both or reset your password.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/email-already-in-use":
      return "That email is already in use. Log in or reset your password.";
    case "auth/weak-password":
      return "Choose a stronger password and try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Couldn’t connect. Check your connection and try again.";
    case "auth/user-disabled":
      return "This account can’t sign in. Contact support for help.";
    default:
      return mode === "signup" ? "Couldn’t create your account. Please try again."
        : mode === "reset" ? "Couldn’t request a password reset. Please try again."
        : "Sign-in is temporarily unavailable. Please try again.";
  }
}

export function SignIn({ signup = false }: { signup?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [reset, setReset] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email")).trim();
    setBusy(true);
    setStatus("");
    try {
      if (reset) {
        await sendPasswordResetEmail(auth(), email);
        setStatus("Check your inbox for a reset link if the account exists.");
        return;
      }
      const action = signup
        ? createUserWithEmailAndPassword
        : signInWithEmailAndPassword;
      const { user } = await action(auth(), email, String(data.get("password")));
      sessionStorage.removeItem("twinkle.guest");
      if (signup) sessionStorage.removeItem(loginUpgradeKey);
      else sessionStorage.setItem(loginUpgradeKey, user.uid);
      router.replace(signup ? "/onboarding" : "/dashboard");
    } catch (error) {
      const message = signInError(error, reset ? "reset" : signup ? "signup" : "login");
      if (reset && message.startsWith("Check your inbox")) setStatus(message);
      else toast({ variant: "error", message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="min-h-svh grid md:grid-cols-2">
      <section className="p-7 lg:p-14 flex flex-col paper">
        <div>
          <Brand />
        </div>
        <div className="max-w-[420px] w-full m-auto py-16">
          <div className="kicker">Creator studio</div>
          <h1 className="mt-5 mb-8 text-5xl">
            {reset
              ? "Reset password"
              : signup
                ? "Create your account"
                : "Welcome back"}
          </h1>
          {configured ? (
            <form className="grid gap-4" onSubmit={submit}>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                autoComplete="email"
                className="h-12"
                type="email"
                required
              />
              {!reset && (
                <>
                  <Label htmlFor="password">
                    Password {signup ? "· 8+ characters" : ""}
                  </Label>
                  <Input
                    id="password"
                    name="password"
                    autoComplete={signup ? "new-password" : "current-password"}
                    className="h-12"
                    type="password"
                    minLength={signup ? 8 : 1}
                    required
                  />
                </>
              )}
              <Button disabled={busy}>
                {busy
                  ? "Working…"
                  : reset
                    ? "Send reset link"
                    : signup
                      ? "Sign up"
                      : "Log in"}{" "}
                <ArrowRight />
              </Button>
              {!signup && (
                <button
                  type="button"
                  onClick={() => {
                    setReset(!reset);
                    setStatus("");
                  }}
                >
                  {reset ? "Back to login" : "Forgot your password?"}
                </button>
              )}
            </form>
          ) : (
            <p className="mb-6">
              Account access is temporarily unavailable. Please try again later.
            </p>
          )}
          <p role="status">{status}</p>
          <p className="mt-5 text-sm">
            {signup ? "Already have an account?" : "New to Twinkle?"}{" "}
            <Link className="underline" href={signup ? "/login" : "/signup"}>
              {signup ? "Log in" : "Sign up"}
            </Link>
          </p>
        </div>
      </section>
      <div className="relative hidden md:block">
        <Image
          src="/alps.webp"
          fill
          sizes="50vw"
          priority
          className="object-cover"
          alt="An alpine valley"
        />
      </div>
    </main>
  );
}
