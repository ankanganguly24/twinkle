"use client";

import { useId, useState } from "react";
import { Switch } from "@/components/ui/switch";

const editOptions = [
  "Captions",
  "Reduce background noise",
  "Trim long pauses",
  "Remove fumbles and fillers",
  "Add music",
  "Add visuals",
];

export function EditBrief({
  sample = false,
  value,
  onChange,
}: {
  sample?: boolean;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const [attachments, setAttachments] = useState<File[]>([]);
  return (
    <fieldset className="mt-5 grid min-w-0 gap-3 border bg-card p-3 md:p-4">
      <legend className="px-1 font-ui text-xs font-semibold">
        {sample ? "Example editing controls" : "Local edit brief"}
      </legend>
      {!sample && (
        <p className="text-xs">
          Draft your instructions here. Automatic editing is in development.
        </p>
      )}
      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        {editOptions.map((option, index) => (
          <label
            key={option}
            className="flex items-center justify-between gap-2 text-xs"
          >
            <span>{option}</span>
            <Switch aria-label={option} defaultChecked={index < 4} />
          </label>
        ))}
      </div>
      <label className="font-ui text-xs font-medium" htmlFor={id}>
        Edit directions
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={1000}
        className="min-w-0 border bg-background p-2 text-sm"
        placeholder="Keep the pause before the punchline."
        {...(value === undefined
          ? {
              defaultValue: sample
                ? "Show my photo when I mention my knee."
                : undefined,
            }
          : {
              value,
              onChange: (event) => onChange?.(event.currentTarget.value),
            })}
      />
      {!sample && (
        <>
          <label className="grid gap-1 font-ui text-xs">
            Attach reference photos or clips
            <input
              type="file"
              multiple
              accept="image/*,video/*"
              className="w-full text-xs"
              onChange={(event) =>
                setAttachments(Array.from(event.currentTarget.files ?? []))
              }
            />
          </label>
          {attachments.length > 0 && (
            <p className="text-xs" role="status">
              {attachments.length} local{" "}
              {attachments.length === 1 ? "attachment" : "attachments"}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
