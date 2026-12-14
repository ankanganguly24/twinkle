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
import { auth, configured } from "./firebase";
export function SignIn({ signup = false }: { signup?: boolean }) {
  const router = useRouter();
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
      await action(auth(), email, String(data.get("password")));
      sessionStorage.removeItem("twinkle.guest");
      router.replace(signup ? "/onboarding" : "/dashboard");
    } catch {
      setStatus(
        "Unable to continue. Check your details and connection, then try again.",
      );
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
              This preview uses a temporary guest profile. Account access
              requires a connected Firebase project.
            </p>
          )}
          <p role="status">{status}</p>
          <Button
            className="mt-5 w-full"
            variant={configured ? "outline" : "default"}
            disabled={busy}
            onClick={() => {
              sessionStorage.setItem("twinkle.guest", "yes");
              router.push("/onboarding");
            }}
          >
            Continue as guest <ArrowRight />
          </Button>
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
          src="/alps.png"
          fill
          sizes="50vw"
          className="object-cover"
          alt="An alpine valley"
        />
      </div>
    </main>
  );
}
