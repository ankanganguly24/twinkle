"use client";

import { useId, useRef, useState } from "react";
import { genUploader } from "uploadthing/client";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { auth, configured } from "@/features/account/firebase";
import type { MediaRouter } from "@/features/media/upload-router";

const { uploadFiles } = genUploader<MediaRouter>();
const projectResponse = z.object({ id: z.string() });
const reservationResponse = z.object({ upload: z.object({ id: z.string() }) });
const capabilitiesResponse = z.object({ publicUploads: z.boolean() });

export function PublicUpload({ file }: { file: File }) {
  const storageId = useId();
  const [choice, setChoice] = useState<"local" | "public">("local");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [remote, setRemote] = useState<{
    projectId: string;
    uploadId: string;
  } | null>(null);
  const keys = useRef({
    project: crypto.randomUUID(),
    upload: crypto.randomUUID(),
  });
  const pending = useRef<{ projectId: string; uploadId?: string } | null>(null);

  async function upload() {
    if (choice !== "public" || busy) return;
    setBusy(true);
    setStatus("");
    try {
      const user = configured ? auth().currentUser : null;
      if (!user) {
        setStatus("Sign in to upload. Your clip stays local.");
        return;
      }
      const token = await user.getIdToken();
      const headers = {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      };
      const capability = await fetch("/api/capabilities", { headers });
      if (
        !capability.ok ||
        !capabilitiesResponse.parse(await capability.json()).publicUploads
      ) {
        setStatus(
          "Public uploads are temporarily unavailable. Your clip stays on this device.",
        );
        return;
      }
      if (!pending.current) {
        const response = await fetch("/api/projects", {
          method: "POST",
          headers: { ...headers, "Idempotency-Key": keys.current.project },
          body: JSON.stringify({
            title: (file.name.replace(/\.[^.]+$/, "") || "Video").slice(0, 120),
          }),
        });
        if (!response.ok) throw new Error("Could not create the project.");
        pending.current = {
          projectId: projectResponse.parse(await response.json()).id,
        };
      }
      const projectId = pending.current.projectId;
      if (!pending.current.uploadId) {
        const response = await fetch(
          "/api/projects/" + projectId + "/uploads",
          {
            method: "POST",
            headers: { ...headers, "Idempotency-Key": keys.current.upload },
            body: JSON.stringify({
              publicConsent: true,
              file: {
                name: file.name,
                size: file.size,
                type: file.type,
                purpose: "source",
              },
            }),
          },
        );
        if (!response.ok)
          throw new Error("Could not reserve this video for upload.");
        pending.current.uploadId = reservationResponse.parse(
          await response.json(),
        ).upload.id;
      }
      const uploadId = pending.current.uploadId;
      setRemote({ projectId, uploadId });
      await uploadFiles("publicMedia", {
        files: [file],
        input: { projectId, uploadId },
        headers: { Authorization: "Bearer " + token },
      });
      setStatus(
        "Uploaded publicly. The cloud copy is scheduled for deletion after seven days.",
      );
    } catch {
      setStatus(
        pending.current?.uploadId
          ? "Upload could not be confirmed. Request cloud deletion before trying again."
          : "Upload failed. Your original remains on this device.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!remote || busy) return;
    setBusy(true);
    try {
      const user = configured ? auth().currentUser : null;
      if (!user) throw new Error();
      const response = await fetch(
        "/api/projects/" + remote.projectId + "/uploads/" + remote.uploadId,
        {
          method: "DELETE",
          headers: { Authorization: "Bearer " + (await user.getIdToken()) },
        },
      );
      if (!response.ok) throw new Error();
      setStatus("Cloud deletion requested. Your local original remains.");
      setRemote(null);
      pending.current = null;
      keys.current = {
        project: crypto.randomUUID(),
        upload: crypto.randomUUID(),
      };
      setChoice("local");
    } catch {
      setStatus("Could not request deletion. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="w-full max-w-xl border bg-card p-4"
      aria-label="Clip storage"
    >
      <h3 className="font-semibold">Storage for {file.name}</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Your clip stays on this device unless you choose public cloud storage.
        Anyone with the public file link can view or download it while it
        exists.
      </p>
      {!remote && (
        <fieldset disabled={busy} className="mt-3 grid gap-2 text-sm">
          <legend className="sr-only">Choose storage</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={storageId}
              checked={choice === "local"}
              onChange={() => {
                setChoice("local");
                setStatus("");
              }}
            />
            Keep on this device
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={storageId}
              checked={choice === "public"}
              onChange={() => {
                setChoice("public");
                setStatus("");
              }}
            />
            Allow this clip to be uploaded publicly for seven days. Anyone with the link can save a copy, and links may work briefly after deletion.
          </label>
          {choice === "public" && (
            <Button type="button" onClick={upload} disabled={busy}>
              Upload publicly
            </Button>
          )}
        </fieldset>
      )}
      {remote && (
        <Button
          type="button"
          variant="outline"
          onClick={remove}
          disabled={busy}
        >
          Delete cloud copy
        </Button>
      )}
      {status && (
        <p role="status" className="mt-2 text-sm">
          {status}
        </p>
      )}
    </section>
  );
}
