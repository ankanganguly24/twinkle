import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  formats,
  niches,
  languages,
  profileSchema,
  type Profile,
} from "./profile";
const steps = [
  { key: "name", title: "What should we call you?", options: [] },
  { key: "niche", title: "What do you film most?", options: niches },
  { key: "format", title: "How do you like to shoot?", options: formats },
  { key: "language", title: "Choose your captions.", options: languages },
] as const;
type Props = {
  initial: Profile | null;
  finish: (p: Profile) => Promise<void>;
  logout: () => Promise<void>;
};
export function Onboarding({ initial, finish, logout }: Props) {
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Record<"name" | "niche" | "format" | "language", string> & Pick<Profile, "experience" | "audience">>(
    initial ?? { name: "", niche: "", format: "", language: "English" },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const step = steps[index];
  const last = index === steps.length - 1;
  return (
    <main className="paper min-h-svh">
      <header className="wrap h-24 flex justify-between items-center">
        <Brand />
        <Button variant="ghost" onClick={logout}>
          Log out
        </Button>
      </header>
      <form
        className="w-[90%] max-w-xl mx-auto py-14"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!last) {
            setIndex(index + 1);
            return;
          }
          setBusy(true);
          setError(false);
          try {
            await finish(profileSchema.parse(draft));
          } catch {
            setBusy(false);
            setError(true);
          }
        }}
      >
        <div className="kicker">Creator profile · {index + 1} of 4</div>
        <Progress
          value={(index + 1) * 25}
          className="my-6 h-1 bg-border"
          aria-label="Profile progress"
        />
        <h1 className="text-5xl mb-8" id="question" aria-live="polite">
          {step.title}
        </h1>
        {index === 0 ? (
          <Input
            className="bg-card h-14 md:text-lg"
            aria-labelledby="question"
            placeholder="First name or creator name"
            autoComplete="nickname"
            value={draft.name}
            maxLength={48}
            required
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        ) : (
          <div className="grid gap-3">
            {step.options.map((option) => {
              const active = draft[step.key] === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  className="flex justify-between p-5 bg-card border aria-pressed:border-foreground hover:border-primary"
                  onClick={() => setDraft({ ...draft, [step.key]: option })}
                >
                  <span>
                    {option}
                    {last &&
                      (option === "English"
                        ? " · I went for a run today."
                        : " · Aaj main run pe gaya.")}
                  </span>
                  {active && <Check className="text-primary" />}
                </button>
              );
            })}
          </div>
        )}
        {last && <fieldset className="mt-8 grid gap-4 border bg-card p-5">
          <legend className="px-2 font-semibold">Your creator brief</legend>
          <label className="grid gap-2 text-sm font-semibold">
            What can you teach or show that comes from your own experience?
            <textarea className="min-h-20 border bg-background p-3 font-normal" maxLength={240}
              value={draft.experience ?? ""} onChange={event => setDraft({ ...draft, experience: event.target.value })}
              placeholder="Topics you know, your point of view, or the voice you want to be known for" />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Who do you want to reach, and what should your videos do for them?
            <textarea className="min-h-20 border bg-background p-3 font-normal" maxLength={240}
              value={draft.audience ?? ""} onChange={event => setDraft({ ...draft, audience: event.target.value })}
              placeholder="New gym members who feel out of place. Help them train with confidence." />
          </label>
          <p className="text-xs text-muted-foreground">
            Optional. This helps tailor your daily ideas.
          </p>
        </fieldset>}
        <div className="mt-10 flex justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={!index || busy}
            onClick={() => setIndex(index - 1)}
          >
            Back
          </Button>
          <Button disabled={!draft[step.key].trim() || busy}>
            {busy ? "Saving…" : last ? "Open studio" : "Continue"}
            <ArrowRight />
          </Button>
        </div>
        {error && <p role="alert">Couldn’t save your profile. Please retry.</p>}
      </form>
    </main>
  );
}
