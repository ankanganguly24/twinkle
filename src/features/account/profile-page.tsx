"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  formats,
  languages,
  niches,
  profileSchema,
  type Profile,
} from "./profile";

export function ProfilePage({
  profile,
  onSave,
}: {
  profile: Profile;
  onSave: (profile: Profile) => Promise<Profile>;
}) {
  const [form, setForm] = useState(profile);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const parsed = profileSchema.safeParse(form);
    if (!parsed.success) {
      setError("Check your profile fields and try again.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      setForm(await onSave(parsed.data));
      setSaved(true);
    } catch {
      setError("Your changes could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function change(next: Profile) {
    setForm(next);
    setSaved(false);
    setError("");
  }

  const fieldClass = "mt-2 min-h-11 w-full border bg-background px-3 text-sm";
  return (
    <div className="mx-auto max-w-5xl">
      <p className="kicker">Your creator setup</p>
      <h1 className="mb-6 mt-3 text-4xl">Profile</h1>
      <form onSubmit={submit} className="grid gap-5 border bg-card p-5 md:p-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Name
            <Input
              className="mt-2 h-11"
              value={form.name}
              maxLength={48}
              required
              onChange={(e) => change({ ...form, name: e.target.value })}
            />
          </label>
          <label className="text-sm font-semibold">
            Creator focus
            <select
              className={fieldClass}
              value={form.niche}
              onChange={(e) => {
                const value = niches.find((item) => item === e.target.value);
                if (value) change({ ...form, niche: value });
              }}
            >
              {niches.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Video style
            <select
              className={fieldClass}
              value={form.format}
              onChange={(e) => {
                const value = formats.find((item) => item === e.target.value);
                if (value) change({ ...form, format: value });
              }}
            >
              {formats.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Caption language
            <select
              className={fieldClass}
              value={form.language}
              onChange={(e) => {
                const value = languages.find((item) => item === e.target.value);
                if (value) change({ ...form, language: value });
              }}
            >
              {languages.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="text-sm font-semibold">
          What can you talk about from experience?
          <textarea
            className={fieldClass + " py-3"}
            rows={3}
            maxLength={240}
            value={form.experience ?? ""}
            placeholder="For example, starting strength training at home"
            onChange={(e) => change({ ...form, experience: e.target.value })}
          />
        </label>
        <label className="text-sm font-semibold">
          Who are you making videos for?
          <textarea
            className={fieldClass + " py-3"}
            rows={3}
            maxLength={240}
            value={form.audience ?? ""}
            placeholder="For example, people new to the gym"
            onChange={(e) => change({ ...form, audience: e.target.value })}
          />
        </label>
        <p className="text-xs text-muted-foreground">Share your point of view and what you want your audience to achieve.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
          {saved && (
            <span role="status" className="text-sm">
              Profile updated.
            </span>
          )}
          {error && (
            <span role="alert" className="text-sm">
              {error}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
