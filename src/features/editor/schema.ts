import { z } from "zod";
import { firstCut } from "./auto-edit-schema";
import { resourceId as id } from "../projects/project-schema";
import { ProjectError } from "../projects/project-service";
export { id };
export function fail(message = "Invalid edit.", status = 400): never {
  throw new ProjectError(status, message);
}
export const ms = z.int().min(0).max(180000);
import { captionModes } from "./caption-display";

const unit = z.number().min(0).max(1);
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const position = z.enum(["top", "center", "bottom"]);
const label = z.string().trim().min(1).max(120);
export const style = z
  .strictObject({
    font: z.enum(["Inter", "Manrope"]),
    size: z.int().min(10).max(120),
    color,
    highlight: color,
    animation: z.enum(["none", "fade", "pop"]),
    emoji: z.boolean(),
    lineLength: z.int().min(4).max(80),
    position,
    mode: z.enum(captionModes),
    bold: z.boolean(),
    preset: id,
  })
  .partial();
export const preset = z.strictObject({
  name: label,
  kind: z.enum(["caption", "editing", "thumbnail", "export"]),
  settings: style,
});
export const kit = z.strictObject({
  name: label,
  logos: z.array(id).max(8).default([]),
  fonts: z
    .array(z.enum(["Inter", "Manrope"]))
    .max(2)
    .default([]),
  colors: z.array(color).max(12).default([]),
  styles: z.array(id).max(12).default([]),
});
export const dictionary = z.strictObject({
  entries: z
    .array(
      z.strictObject({
        term: label,
        spelling: label,
        pronunciation: label.optional(),
      }),
    )
    .max(150),
});
const range = { startMs: ms, endMs: ms };
export const word = z.strictObject({
  ...range,
  text: label,
  confidence: unit.optional(),
  speaker: label.optional(),
});
const cue = z.strictObject({
  id,
  ...range,
  text: z.string().trim().min(1).max(500),
  words: z.array(word).max(100).optional(),
  visible: z.boolean().optional(),
  style: style.optional(),
  emphasis: z.boolean().optional(),
});
export const track = z.strictObject({
  language: label,
  cues: z.array(cue).max(500),
  style: style.optional(),
});
export const mix = z
  .strictObject({
    voice: unit,
    music: unit,
    effects: unit,
    mute: z.boolean(),
    removeMusic: z.boolean(),
    ducking: z.boolean(),
    fadeInMs: ms,
    fadeOutMs: ms,
    noiseReduction: unit,
    normalize: z.boolean(),
  })
  .partial();
const crop = z
  .strictObject({
    x: unit,
    y: unit,
    width: unit.positive(),
    height: unit.positive(),
  })
  .refine((c) => c.x + c.width <= 1 && c.y + c.height <= 1);
export const thumbnail = z
  .strictObject({
    frameMs: ms.optional(),
    assetId: id.optional(),
    title: label.optional(),
    crop: crop.optional(),
  })
  .refine((t) => t.frameMs !== undefined || !!t.assetId);
const clip = z.strictObject({
  id,
  assetId: id,
  ...range,
  role: z.enum(["intro", "outro", "a-roll", "b-roll"]).optional(),
  crop: crop.optional(),
});
export const kinds = [
  "b-roll",
  "image",
  "gif",
  "text",
  "title",
  "transition",
  "zoom",
  "motion",
  "speaker",
  "cta",
  "music",
  "effects",
  "voice",
] as const;
const element = z
  .strictObject({
    id,
    ...range,
    kind: z.enum(kinds),
    enabled: z.boolean().optional(),
    assetId: id.optional(),
    text: label.optional(),
    style: style.optional(),
    x: unit.optional(),
    y: unit.optional(),
    width: unit.positive().optional(),
  })
  .refine((e) =>
    ["b-roll", "image", "gif", "music", "effects", "voice"].includes(e.kind)
      ? !!e.assetId && !e.text
      : !e.assetId && (["transition", "zoom"].includes(e.kind) || !!e.text),
  );
const framing = z.strictObject({
  ratio: z.enum(["9:16", "4:5", "1:1", "16:9"]),
  mode: z.enum(["fit", "fill", "crop"]),
  safeArea: z.boolean(),
  crop: crop.optional(),
});
export const draft = z.strictObject({
  clips: z.array(clip).max(60),
  elements: z.array(element).max(80).default([]),
  mix: mix.default({}),
  framing: framing.default({ ratio: "9:16", mode: "fit", safeArea: true }),
  tracks: z.array(track.extend({ id })).max(12).default([]),
  thumbnail: thumbnail.optional(),
  firstCut: firstCut.optional(),
  speechTiming: z.strictObject({ before: id, applied: id, fillers: z.int().nonnegative(), pauses: z.int().nonnegative() }).optional(),
  fillerCleanup: z.strictObject({ before: id, applied: id }).optional(),
});
export type Edit = z.infer<typeof draft>;
export type Track = z.infer<typeof track>;
export const duration = (d: Edit) =>
  d.clips.reduce((n, c) => n + c.endMs - c.startMs, 0);
function unique(items: { id: string }[]) {
  if (new Set(items.map((x) => x.id)).size !== items.length)
    fail("Duplicate IDs.");
}
export function validate(d: Edit) {
  const total = duration(d);
  if (total > 180000 || Buffer.byteLength(JSON.stringify(d)) > 500000)
    fail("Draft exceeds limits.", 413);
  unique(d.clips);
  unique(d.elements);
  unique(d.tracks);
  if (d.firstCut) {
    unique(d.firstCut.cuts);
    let end = 0;
    for (const cut of d.firstCut.cuts) {
      if (cut.startMs < end || cut.endMs <= cut.startMs || cut.endMs >= d.firstCut.durationMs)
        fail("Invalid first-cut range.");
      end = cut.endMs;
    }
    const slot = d.firstCut.brollSlot;
    if (slot && (slot.endMs <= slot.startMs || slot.endMs > total))
      fail("Invalid cutaway timing.");
  }
  for (const c of d.clips) if (c.endMs <= c.startMs) fail();
  for (const e of d.elements)
    if (e.endMs <= e.startMs || e.endMs > total) fail();
  if (
    (d.thumbnail?.frameMs ?? -1) >= total ||
    Math.max(d.mix.fadeInMs ?? 0, d.mix.fadeOutMs ?? 0) > total
  )
    fail();
  for (const t of d.tracks) {
    unique(t.cues);
    let last = 0;
    for (const c of t.cues) {
      if (c.startMs < last || c.endMs <= c.startMs || c.endMs > total)
        fail("Invalid or overlapping cue.");
      last = c.endMs;
      let prev = c.startMs;
      for (const w of c.words ?? []) {
        if (w.startMs < prev || w.endMs <= w.startMs || w.endMs > last)
          fail("Invalid word timing.");
        prev = w.endMs;
      }
    }
  }
  return d;
}
const operations = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.enum(["add", "restore"]),
    clip,
    index: z.int().nonnegative().optional(),
  }),
  z.strictObject({ op: z.literal("trim"), id, ...range }),
  z.strictObject({ op: z.literal("split"), id, atMs: ms, newId: id }),
  z.strictObject({ op: z.enum(["remove", "combine", "removeElement"]), id }),
  z.strictObject({ op: z.literal("move"), id, index: z.int().nonnegative() }),
  z.strictObject({ op: z.literal("element"), element }),
  z.strictObject({ op: z.literal("frame"), framing }),
  z.strictObject({
    op: z.literal("moveElement"),
    id,
    ...range,
    x: unit.optional(),
    y: unit.optional(),
  }),
]);
export function changeEdit(d: Edit, input: unknown) {
  for (const o of z
    .strictObject({ operations: z.array(operations).min(1).max(100) })
    .parse(input).operations) {
    if ("clip" in o) {
      if ((o.index ?? 0) > d.clips.length) fail();
      d.clips.splice(o.index ?? d.clips.length, 0, o.clip);
      continue;
    }
    if (o.op === "frame") {
      d.framing = o.framing;
      continue;
    }
    if (o.op === "element") {
      d.elements = d.elements.filter((e) => e.id !== o.element.id);
      d.elements.push(o.element);
      continue;
    }
    if (o.op === "moveElement" || o.op === "removeElement") {
      const i = d.elements.findIndex((e) => e.id === o.id);
      if (i < 0) fail();
      if (o.op === "removeElement") d.elements.splice(i, 1);
      else {
        const { op, ...data } = o;
        if (op) d.elements[i] = { ...d.elements[i], ...data };
      }
      continue;
    }
    const i = d.clips.findIndex((c) => c.id === o.id);
    const c = d.clips[i];
    if (!c) fail();
    switch (o.op) {
      case "remove":
        d.clips.splice(i, 1);
        break;
      case "trim":
        c.startMs = o.startMs;
        c.endMs = o.endMs;
        break;
      case "move":
        if (o.index >= d.clips.length) fail();
        d.clips.splice(i, 1);
        d.clips.splice(o.index, 0, c);
        break;
      case "split":
        if (o.atMs <= c.startMs || o.atMs >= c.endMs) fail();
        d.clips.splice(i + 1, 0, { ...c, id: o.newId, startMs: o.atMs });
        c.endMs = o.atMs;
        break;
      case "combine": {
        const next = d.clips[i + 1];
        if (!next || next.assetId !== c.assetId || next.startMs !== c.endMs)
          fail("Only contiguous source ranges can merge.");
        c.endMs = next.endMs;
        d.clips.splice(i + 1, 1);
      }
    }
  }
  return d;
}
export function changeTrack(t: Track, input: unknown) {
  const ops = z.union([
    z.strictObject({
      op: z.literal("replace"),
      find: label,
      replacement: z.string().max(120),
    }),
    z.strictObject({
      op: z.literal("update"),
      id,
      changes: cue.omit({ id: true }).partial(),
    }),
    z.strictObject({
      op: z.literal("split"),
      id,
      atMs: ms,
      newId: id,
      offset: z.int().positive(),
    }),
    z.strictObject({ op: z.enum(["merge", "reset", "remove"]), id }),
    z.strictObject({ op: z.literal("add"), cue }),
  ]);
  for (const o of z
    .strictObject({ operations: z.array(ops).min(1).max(100) })
    .parse(input).operations) {
    if (o.op === "replace") {
      for (const c of t.cues) {
        if (c.text.includes(o.find)) {
          c.text = c.text.replaceAll(o.find, () => o.replacement);
          if (c.text.length > 500) fail("Caption too long.");
          delete c.words;
        }
      }
      continue;
    }
    if (o.op === "add") {
      t.cues.push(o.cue);
      t.cues.sort((a, b) => a.startMs - b.startMs);
      continue;
    }
    const i = t.cues.findIndex((c) => c.id === o.id);
    const c = t.cues[i];
    if (!c) fail();
    if (o.op === "update") {
      if (o.changes.text) delete c.words;
      Object.assign(c, o.changes);
    }
    if (o.op === "reset") {
      delete c.style;
      delete c.visible;
      delete c.emphasis;
    }
    if (o.op === "remove") t.cues.splice(i, 1);
    if (o.op === "split") {
      delete c.words;
      t.cues.splice(i + 1, 0, {
        ...c,
        id: o.newId,
        text: c.text.slice(o.offset),
        startMs: o.atMs,
      });
      c.endMs = o.atMs;
      c.text = c.text.slice(0, o.offset);
    }
    if (o.op === "merge") {
      const n = t.cues[i + 1];
      if (!n) fail();
      c.text += " " + n.text;
      c.endMs = n.endMs;
      delete c.words;
      t.cues.splice(i + 1, 1);
    }
  }
}
