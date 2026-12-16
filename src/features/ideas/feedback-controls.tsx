"use client";

import { useEffect, useState } from "react";
import { Heart, ThumbsDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { auth } from "@/features/account/firebase";
import { feedbackListSchema, feedbackReasons, type FeedbackInput, type FeedbackItem } from "./creator-memory-schema";

async function requestFeedback(method: "GET" | "POST" | "DELETE", body?: FeedbackInput, signal?: AbortSignal) {
  const user = auth().currentUser;
  if (!user) throw new Error("Sign in to use creator memory.");
  const response = await fetch("/api/ideas/feedback", {
    method,
    headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!response.ok) throw new Error("Creator memory is temporarily unavailable.");
  if (response.status === 204) return [];
  const payload: { items?: unknown } = await response.json();
  return feedbackListSchema.parse(payload.items);
}

export function useCreatorFeedback() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void requestFeedback("GET", undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) setItems(result); })
      .catch(() => { if (!controller.signal.aborted) setMessage("Couldn’t load your creator memory."); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

  async function update(method: "POST" | "DELETE", feedback?: FeedbackInput) {
    setBusy(true);
    setMessage("");
    try {
      setItems(await requestFeedback(method, feedback));
      setMessage(method === "DELETE" ? "Creator memory cleared." : "Saved to your creator memory.");
    } catch {
      setMessage("Couldn’t save your preference. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return { items, busy, message, update };
}

type FeedbackTarget = { kind: "daily"; id: string } | { kind: "youtube"; id: string; title: string };

export function FeedbackControls({ target, memory }: {
  target: FeedbackTarget;
  memory: ReturnType<typeof useCreatorFeedback>;
}) {
  const saved = memory.items.find(item => item.kind === target.kind && item.id === target.id && item.reaction !== "used");
  const [reason, setReason] = useState<FeedbackInput["reason"] | "">();
  const selectedReason = reason ?? saved?.reason ?? "";
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2" aria-label="Rate this idea">
        <Button type="button" variant="outline" disabled={memory.busy}
          aria-pressed={saved?.reaction === "love"} onClick={() => void memory.update("POST", { ...target, reason: selectedReason || undefined, reaction: "love" })}>
          <Heart /> Love this
        </Button>
        <Button type="button" variant="outline" disabled={memory.busy}
          aria-pressed={saved?.reaction === "skip"} onClick={() => void memory.update("POST", { ...target, reason: selectedReason || undefined, reaction: "skip" })}>
          <ThumbsDown /> Skip this
        </Button>
      </div>
      <fieldset className="grid gap-2">
        <legend className="text-xs text-muted-foreground">What stood out? <span>(optional)</span></legend>
        <div className="flex flex-wrap gap-2">
          {feedbackReasons.map(value => <Button key={value} type="button" size="sm"
            variant={selectedReason === value ? "secondary" : "outline"}
            aria-pressed={selectedReason === value} onClick={() => setReason(selectedReason === value ? "" : value)}>
            {value}
          </Button>)}
        </div>
      </fieldset>
    </div>
  );
}

export function CreatorMemorySettings() {
  const memory = useCreatorFeedback();
  const [confirm, setConfirm] = useState(false);

  return (
    <section className="mt-6 border bg-card p-5 md:p-8" aria-labelledby="memory-settings">
      <h2 className="text-2xl" id="memory-settings">Creator memory</h2>
      <p className="mt-2 text-sm text-muted-foreground">Your reactions and the ideas you choose help shape future recommendations.</p>
      {memory.items.length > 0 && <ul className="my-4 divide-y border-y">
        {memory.items.map(item => <li className="grid gap-1 py-3 text-sm" key={`${item.kind}-${item.id}-${item.reaction}`}>
          <span className="font-semibold">{item.title}</span>
          <span className="text-muted-foreground">
            {{ love: "Loved", skip: "Skipped", used: "Used as a starting point" }[item.reaction]}
            {item.reason && ` · ${item.reason}`}
          </span>
        </li>)}
      </ul>}
      {!memory.busy && !memory.items.length && <p className="my-4 text-sm text-muted-foreground">No feedback saved yet.</p>}
      {memory.items.length > 0 && (confirm ? <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
        <Button variant="destructive" disabled={memory.busy} onClick={() => {
          setConfirm(false);
          void memory.update("DELETE");
        }}>Confirm clear creator memory</Button>
      </div> : <Button className="mt-4" type="button" variant="outline" onClick={() => setConfirm(true)}>Clear creator memory</Button>)}
      <p className="mt-2 text-sm" role="status">{memory.message}</p>
    </section>
  );
}
