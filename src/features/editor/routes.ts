import "server-only";
import { applySpeechTiming } from "./speech-timing";
import { pickResearchedHook } from "./hook-research";
import { hookResearch, openingHook, planSpeechZooms } from "./speech-effects";
import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionToken, sameOrigin } from "../account/auth-routes";
import { getIdentity, AccountApiError } from "../account/firebase-api";
import { projectStore } from "../projects/project-store";
import { ProjectError } from "../projects/project-service";
import { body, key } from "../projects/project-routes";
import { projectRef, mediaRef, readMedia } from "../media/media-store";
import {
  draft,
  id,
  changeEdit,
  changeTrack,
  track,
  mix,
  thumbnail,
  validate,
  duration,
  fail,
  kit,
  preset,
  dictionary,
  kinds,
} from "./schema";
import { reviewCommand } from "./auto-edit-schema";
import { getCaptionPreset } from "./caption-presets";
import { analysisSchema, setFirstCutActive } from "./first-cut";
import { samples } from "./stock";
import { parseSubtitles } from "./subtitles";
import { runEditorJob, enqueue, exportInfo, accessAssets } from "./jobs";
const headers = { "Cache-Control": "no-store" };
function reply(data: unknown, status = 200, version?: number) {
  return NextResponse.json(data, {
    status,
    headers: {
      ...headers,
      ...(version !== undefined ? { ETag: '"' + version + '"' } : {}),
    },
  });
}
const missing = () => fail("Resource not found.", 404);
const builtins = [
  {
    id: "classic",
    name: "Classic",
    kind: "caption",
    settings: {
      font: "Inter",
      position: "bottom",
      size: 40,
      animation: "none",
    },
  },
  {
    id: "bold",
    name: "Bold",
    kind: "caption",
    settings: { font: "Manrope", bold: true, size: 52, animation: "pop" },
  },
];
const stock = [
  [
    "Fitness demo",
    "b-roll",
    "squat-original.mp4",
    "CRiles23",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:Squats_Wikipedia.webm",
  ],
  [
    "Fitness frame",
    "image",
    "squat-demo.webp",
    "Twinkle / CRiles23",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:Squats_Wikipedia.webm",
  ],
].map(([title, type, url, attribution, terms, source]) => ({
  title,
  type,
  url: "/" + url,
  attribution,
  terms,
  source,
}));
const registration = z.strictObject({
  assetId: id,
  projectId: id,
  rights: z.enum(["owned", "licensed"]),
  rightsConfirmed: z.literal(true),
});
const initialClipAppend = z.object({
  operations: z.array(z.object({
    op: z.literal("add"),
    clip: z.object({
      id,
      assetId: id,
      startMs: z.number().int().nonnegative(),
      endMs: z.number().int().positive(),
    }).passthrough(),
  }).passthrough()).length(1),
});
async function accountRoute(
  req: NextRequest,
  uid: string,
  action: string,
  item: string | undefined,
  input: unknown,
) {
  const db = projectStore(),
    account = db.collection("accounts").doc(uid),
    method = req.method;
  const q = req.nextUrl.searchParams;
  if (action === "catalog")
    return reply({
      languages: ["English", "Hinglish"],
      effects: kinds,
      transitions: ["fade"],
      motion: ["slide"],
      styles: builtins,
      presets: ["draft", "standard", "quality"],
      formats: ["mp4", "srt", "vtt", "overlay", "thumbnail"],
    });
  if (action === "media-library") {
    const { type, search } = z
      .strictObject({
        type: id.optional(),
        search: z.string().max(100).default(""),
      })
      .parse(Object.fromEntries(q));
    return reply({
      assets: [...stock, ...samples].filter(
        (a) =>
          (!type || a.type === type) &&
          a.title.toLowerCase().includes(search.toLowerCase()),
      ),
    });
  }
  if (action === "dictionary") {
    const ref = account.collection("editorSettings").doc("dictionary");
    if (method === "GET")
      return reply((await ref.get()).data() ?? { entries: [] });
    const data = dictionary.parse(input);
    await ref.set(data);
    return reply(data);
  }
  const col = account.collection(action);
  if (method === "GET") {
    const { type, rights, cursor } = z
      .strictObject({
        type: z.string().max(50).optional(),
        rights: z.enum(["owned", "licensed"]).optional(),
        cursor: id.optional(),
      })
      .parse(Object.fromEntries(q));
    let query = col.orderBy("__name__").limit(51);
    if (cursor) query = query.startAfter(cursor);
    const result = await query.get(),
      docs = result.docs.slice(0, 50);
    const entries = docs.map((x) => ({ ...x.data(), id: x.id }));
    const nextCursor = result.size > 50 ? docs.at(-1)?.id : null;
    if (action === "library") {
      const assets = await Promise.all(
        docs.map(async (x) => {
          const a = registration.parse(x.data());
          const m = await mediaRef(a.assetId).get();
          if (!m.exists) return null;
          const r = readMedia(m.data());
          if (
            r.uid !== uid ||
            r.projectId !== a.projectId ||
            r.state !== "ready" ||
            r.expiresAt <= Date.now() ||
            (type && r.type !== type && !r.type.startsWith(type + "/")) ||
            (rights && rights !== a.rights)
          )
            return null;
          return {
            ...a,
            id: x.id,
            type: r.type,
            name: r.name,
            expiresAt: r.expiresAt,
          };
        }),
      );
      return reply({ assets: assets.filter(Boolean), nextCursor });
    }
    return reply(
      action === "styles"
        ? { styles: [...(!cursor ? builtins : []), ...entries], nextCursor }
        : { kits: entries, nextCursor },
    );
  }
  const registrationData =
    action === "library" && method === "POST"
      ? registration.parse(input)
      : undefined;
  const ref = item
    ? col.doc(item)
    : registrationData
      ? col.doc(registrationData.assetId)
      : col.doc();
  return db.runTransaction(async (tx) => {
    const old = await tx.get(ref);
    if (item && !old.exists) return missing();
    if (method === "DELETE") {
      tx.delete(ref);
      return new NextResponse(null, { status: 204, headers });
    }
    if (registrationData) {
      const m = await tx.get(mediaRef(registrationData.assetId));
      if (!m.exists) return missing();
      const r = readMedia(m.data());
      if (
        r.uid !== uid ||
        r.projectId !== registrationData.projectId ||
        !(await tx.get(projectRef(uid, r.projectId))).exists
      )
        return missing();
      if (r.state !== "ready" || r.expiresAt <= Date.now())
        fail("Asset unavailable.", 410);
      if (old.exists && old.get("rights") !== registrationData.rights)
        fail("Rights conflict.", 409);
      tx.set(ref, registrationData);
      return reply({ ...registrationData, id: ref.id }, 201);
    }
    const patch = z.record(z.string(), z.unknown()).parse(input);
    if (!Object.keys(patch).length) fail();
    const data = { ...old.data(), ...patch };
    if (action === "styles") {
      if (item && patch.settings !== undefined) {
        data.settings = {
          ...preset.parse(old.data()).settings,
          ...z.record(z.string(), z.unknown()).parse(patch.settings),
        };
      }
      const value = preset.parse(data);
      tx.set(ref, value);
      return reply({ ...value, id: ref.id }, item ? 200 : 201);
    }
    const value = kit.parse(data);
    for (const logo of value.logos) {
      const m = await tx.get(mediaRef(logo));
      if (
        !m.exists ||
        m.get("uid") !== uid ||
        m.get("state") !== "ready" ||
        m.get("expiresAt") <= Date.now() ||
        !String(m.get("type")).startsWith("image/")
      )
        return missing();
    }
    for (const s of value.styles)
      if (
        !builtins.some((b) => b.id === s) &&
        !(await tx.get(account.collection("styles").doc(s))).exists
      )
        return missing();
    tx.set(ref, value);
    return reply({ ...value, id: ref.id }, item ? 200 : 201);
  });
}
export async function editor(
  req: NextRequest,
  action: string,
  params: Record<string, string> = {},
) {
  try {
    if (!sameOrigin(req) && req.method !== "GET") fail("Origin denied.", 403);
    const { uid } = await getIdentity(getSessionToken(req));
    for (const value of Object.values(params)) id.parse(value);
    const { projectId: p, item } = params,
      method = req.method;
    const input =
      method === "GET" || method === "DELETE" || action === "restore"
        ? undefined
        : await body(req);
    if (!p) return await accountRoute(req, uid, action, item, input);
    const project = projectRef(uid, p),
      db = projectStore(),
      revisions = project.collection("revisions");
    const parent = await project.get();
    if (!parent.exists) return missing();
    const q = req.nextUrl.searchParams;
    if (action === "exports" || action === "previews") {
      if (method === "POST") {
        const job = await enqueue(uid, p, input, key(req), action);
        if (action === "previews" || process.env.VERCEL === "1" || (action === "exports" && (input?.format === "thumbnail" ||
          (process.env.NODE_ENV === "development" && job.firstCutExport))))
          after(() => runEditorJob(job.jobId));
        const { jobId, exportId, state } = job;
        return reply({ jobId, exportId, state }, 202);
      }
      return await exportInfo(req, uid, p, item);
    }
    if (action === "revisions" && !item) {
      let query = revisions.orderBy("version", "desc").limit(51);
      if (q.has("cursor"))
        query = query.startAfter(
          z.coerce.number().int().positive().parse(q.get("cursor")),
        );
      const result = await query.get();
      return reply({
        revisions: result.docs.slice(0, 50).map((x) => ({
          id: x.id,
          version: x.get("version"),
          createdAt: x.get("createdAt"),
        })),
        nextCursor: result.size > 50 ? result.docs[49].get("version") : null,
      });
    }
    if (action === "transcript") {
      const t = await project
        .collection("transcripts")
        .doc(id.parse(q.get("assetId") ?? "latest"))
        .get();
      if (!t.exists) return missing();
      if (t.get("expiresAt") <= Date.now()) fail("Transcript expired.", 410);
      const source = await mediaRef(id.parse(t.get("assetId"))).get();
      if (
        !source.exists ||
        source.get("uid") !== uid ||
        source.get("projectId") !== p
      )
        return missing();
      if (
        source.get("state") !== "ready" ||
        source.get("expiresAt") <= Date.now()
      )
        fail("Source unavailable.", 410);
      return reply(t.data());
    }
    const head = project.collection("editor").doc("head");
    const command = action === "edit" && method === "PATCH" && input && "action" in input
      ? reviewCommand.parse(input) : null;
    let suggestedHook: string | undefined;
    if (command?.action === "hookTitle" && command.enabled && !command.text) {
      const initialHead = await head.get();
      const expected = req.headers.get("if-match");
      if (!expected) fail("If-Match required.", 428);
      if (expected !== `"${initialHead.get("version") ?? 0}"`) fail("Stale revision.", 412);
      const revisionId = initialHead.get("revisionId");
      if (revisionId) {
        const current = draft.parse((await revisions.doc(id.parse(revisionId)).get()).get("edit"));
        await db.runTransaction(tx => accessAssets(uid, p, current, tx));
        const ids = [...new Set(current.clips.map(clip => clip.assetId))];
        const transcripts = ids.length ? await db.getAll(...ids.map(assetId => project.collection("transcripts").doc(assetId))) : [];
        const wordsByAsset = new Map(transcripts.flatMap((transcript, index) => {
          if (!transcript.exists || transcript.get("expiresAt") <= Date.now()) return [];
          return [[ids[index], analysisSchema.parse(transcript.data()).words] as const];
        }));
        suggestedHook = ids.length && wordsByAsset.size === ids.length
          ? await pickResearchedHook(uid, hookResearch(current, wordsByAsset))
          : openingHook(current);
      }
    }

    return await db.runTransaction(async (tx) => {
      if (!(await tx.get(project)).exists) return missing();
      const h = await tx.get(head);
      const version = Number(h.get("version") ?? 0);
      const selected =
        action === "restore" || action === "revisions"
          ? item
          : method === "GET" && q.has("revisionId")
            ? id.parse(q.get("revisionId"))
            : h.get("revisionId");
      const snapshot = selected ? await tx.get(revisions.doc(selected)) : null;
      if (selected && !snapshot?.exists) return missing();
      let d = draft.parse(snapshot?.get("edit") ?? { clips: [] });
      if (method === "GET") {
        // Writes compare against the editor head. Return that same concurrency
        // token for the current edit; old projects can have a head counter that
        // no longer matches the pointed-to revision's stored version.
        const responseVersion = action === "edit" && !q.has("revisionId")
          ? version
          : Number(snapshot?.get("version") ?? 0);
        return reply(
          {
            revisionId: selected ?? null,
            version: responseVersion,
            ...(action === "captions" ? { tracks: d.tracks } : { edit: d }),
          },
          200,
          responseVersion,
        );
      }
      if (action === "imports")
        return reply(parseSubtitles(input, duration(d)));
      if (!req.headers.has("if-match")) fail("If-Match required.", 428);
      const safeInitialClipAppend = action === "edit" && method === "PATCH" && !command &&
        d.clips.length === 0 && (() => {
          const parsed = initialClipAppend.safeParse(input);
          return parsed.success && parsed.data.operations[0].clip.endMs > parsed.data.operations[0].clip.startMs;
        })();
      const generatedTrack = action === "captions" && method === "PUT" ? track.safeParse(input) : null;
      const generatedAsset = action === "captions" && method === "PUT" && item?.startsWith("auto-")
        ? id.safeParse(item.slice("auto-".length))
        : null;
      let safeGeneratedCaptionAppend = false;
      if (generatedTrack?.success && generatedAsset?.success && item === `auto-${generatedAsset.data}` &&
          d.clips.length === 1 && d.clips[0]?.assetId === generatedAsset.data && d.clips[0].startMs === 0) {
        const source = await tx.get(mediaRef(generatedAsset.data));
        safeGeneratedCaptionAppend = source.exists && source.get("uid") === uid && source.get("projectId") === p &&
          source.get("state") === "ready" && Number(source.get("expiresAt")) > Date.now() &&
          String(source.get("type")).startsWith("video/") && Number(source.get("durationMs")) === d.clips[0].endMs;
      }
      const revisionMismatch = req.headers.get("if-match") !== '"' + version + '"';
      if (revisionMismatch && action === "captions" && safeGeneratedCaptionAppend && d.tracks.some((value) => value.id === item)) {
        // A duplicate generated-caption save is complete already. Keep the saved
        // track and the latest edit instead of making a second revision.
        return reply({ revisionId: selected ?? null, version, edit: d }, 200, version);
      }
      if (revisionMismatch && !safeInitialClipAppend && !(safeGeneratedCaptionAppend && !d.tracks.some((value) => value.id === item)))
        fail("Stale revision.", 412);
      const ref = revisions.doc();
      if (action === "edit") {
        if (!command) d = method === "PUT" ? draft.parse(input) : changeEdit(d, input);
        else if (command.action === "applyFirstCut") {
          const job = await tx.get(db.collection("mediaJobs").doc(command.jobId));
          if (!job.exists || job.get("uid") !== uid || job.get("projectId") !== p || job.get("operation") !== "auto_edit")
            return missing();
          if (job.get("state") !== "succeeded") fail("First cut is still processing.", 409);
          if (Number(job.get("expiresAt")) <= Date.now()) fail("First cut expired.", 410);
          const proposal = z.object({ baseVersion: z.int(), edit: draft }).parse(job.get("result"));
          if (proposal.baseVersion !== version) fail("The timeline changed since this proposal. Generate a new first cut.", 412);
          d = proposal.edit;
        } else if (command.action === "setCut") {
          if (!d.firstCut) fail("There is no first cut to review.", 409);
          const transcript = await tx.get(project.collection("transcripts").doc(d.firstCut.assetId));
          if (!transcript.exists || transcript.get("expiresAt") <= Date.now()) fail("Source analysis is no longer available.", 410);
          d = setFirstCutActive(d, command.cutId, command.active, analysisSchema.parse(transcript.data()));
        } else if (command.action === "setBroll") {
          const existing = d.elements.find(effect => effect.id === "auto-broll" && effect.kind === "b-roll");
          if (!command.assetId) {
            if (!existing) fail("Choose a cutaway first.", 409);
            existing.enabled = command.enabled;
          } else {
            const slot = d.firstCut?.brollSlot;
            if (!slot) fail("This cut has no suggested cutaway.", 409);
            const entry = await tx.get(db.collection("accounts").doc(uid).collection("library").doc(command.assetId));
            if (!entry.exists) return missing();
            const registered = registration.safeParse(entry.data());
            if (!registered.success || registered.data.assetId !== command.assetId ||
                command.assetId === d.firstCut?.assetId) fail("Choose a different video from your cleared library.");
            const source = await tx.get(mediaRef(command.assetId));
            if (!source.exists) return missing();
            const media = readMedia(source.data());
            if (!registered.success || media.uid !== uid || media.projectId !== registered.data.projectId)
              return missing();
            if (media.expiresAt <= Date.now()) fail("Cutaway expired.", 410);
            if (!media.durationMs || media.state !== "ready" || !media.type.startsWith("video/"))
              fail("Cutaway is not ready.", 409);
            d.elements = d.elements.filter(effect => effect.id !== "auto-broll");
            d.elements.push({ id: "auto-broll", kind: "b-roll", assetId: command.assetId,
              startMs: slot.startMs, endMs: Math.min(slot.endMs, slot.startMs + media.durationMs), enabled: command.enabled });
          }
        } else if (command.action === "autoZoom") {
          const zooms = command.enabled ? planSpeechZooms(d, command.preset) : [];
          if (command.enabled && !zooms.length) fail("No timed speech long enough for a zoom was found.", 409);
          d.elements = d.elements.filter(effect => effect.id !== "auto-zoom" && !effect.id.startsWith("speech-zoom-"));
          d.elements.push(...zooms);
        } else if (command.action === "removeFillers" || command.action === "trimPauses") {
          const prior = d.speechTiming;
          const legacy = d.fillerCleanup;
          const cleanup = prior ?? legacy;
          const filler = command.action === "removeFillers";
          const switches = {
            fillers: filler ? command.enabled : !!(prior?.fillers || legacy),
            pauses: filler ? !!prior?.pauses : command.enabled,
          };
          const wasEnabled = filler ? !!(prior?.fillers || legacy) : !!prior?.pauses;
          if (command.enabled === wasEnabled) fail(`This speech edit is already ${wasEnabled ? "on" : "off"}.`, 409);
          if (!selected || !d.clips.length) fail("Add a video to the timeline first.", 409);

          let base = d;
          if (cleanup) {
            const [original, applied] = await tx.getAll(revisions.doc(cleanup.before), revisions.doc(cleanup.applied));
            if (!original.exists || !applied.exists) fail("The earlier speech edit revision is unavailable.", 409);
            const appliedEdit = draft.parse(applied.get("edit"));
            const timingSignature = (edit: typeof d) => JSON.stringify([
              edit.clips,
              edit.tracks.map(track => ({ ...track, style: undefined, cues: track.cues.map(cue => ({ ...cue, style: undefined })) })),
              edit.elements,
              edit.thumbnail,
            ]);
            if (timingSignature(d) !== timingSignature(appliedEdit))
              fail("The timeline changed after speech cleanup. Restore the earlier revision from Timeline to keep those edits in history.", 409);
            base = draft.parse(original.get("edit"));
            for (const track of base.tracks) {
              const current = d.tracks.find(candidate => candidate.id === track.id);
              if (!current) continue;
              if (current.style) track.style = current.style;
              else delete track.style;
              for (const cue of track.cues) {
                const style = current.cues.find(candidate => candidate.id === cue.id)?.style ?? current.style;
                if (style) cue.style = style;
                else delete cue.style;
              }
            }
            base = { ...base, framing: d.framing, mix: d.mix };
          }
          if (switches.fillers || switches.pauses) {
            const ids = [...new Set(base.clips.map(clip => clip.assetId))];
            const transcripts = await tx.getAll(...ids.map(assetId => project.collection("transcripts").doc(assetId)));
            const sourceSpeech = new Map(transcripts.map((transcript, index) => {
              if (!transcript.exists || transcript.get("expiresAt") <= Date.now())
                fail("Generate a fresh transcript for each clip before applying speech edits.", 409);
              const analysis = analysisSchema.parse(transcript.data());
              if (switches.pauses && !analysis.speech)
                fail("Analyze voice activity before trimming pauses.", 409);
              return [ids[index], analysis] as const;
            }));
            const result = applySpeechTiming(base, sourceSpeech, switches);
            if (!result.edit || (command.enabled && !(filler ? result.fillers : result.pauses))) {
              const found = filler ? result.fillerCandidates : result.pauseCandidates;
              fail(found ? "Speech candidates were found, but cutting them would risk nearby words or exceed timeline limits." :
                filler ? "No clear filler sounds were detected in the kept footage." : "No long gaps between spoken phrases were detected.", 422);
            }
            d = {
              ...result.edit,
              speechTiming: { before: cleanup?.before ?? selected, applied: ref.id, fillers: result.fillers, pauses: result.pauses },
            };
            delete d.fillerCleanup;
          } else {
            d = base;
            delete d.fillerCleanup;
            delete d.speechTiming;
          }
        } else if (command.action === "hookTitle") {
          d.elements = d.elements.filter(effect => effect.id !== "opening-hook");
          if (command.enabled) {
            const text = command.text ?? suggestedHook;
            const endMs = Math.min(duration(d), 3000);
            if (!text || !endMs) fail("No strong hook was found in the captions. Check the transcript or enter a title manually.", 409);
            d.elements.push({ id: "opening-hook", kind: "title", startMs: 0, endMs, text, style: { bold: true, position: "top" } });
          }
        } else if (command.action === "captionStyle") {
          if (!d.tracks.length) fail("Generate or import captions first.", 409);
          const settings = getCaptionPreset(command.preset).settings;
          for (const track of d.tracks) {
            track.style = { ...track.style, ...settings, preset: command.preset };
            for (const cue of track.cues) cue.style = { ...cue.style, ...settings, preset: command.preset };
          }
        } else if (command.action === "captionMode") {
          if (!d.tracks.length) fail("Generate or import captions first.", 409);
          for (const track of d.tracks) {
            track.style = { ...track.style, mode: command.mode, ...(command.animation ? { animation: command.animation } : {}) };
            for (const cue of track.cues) cue.style = {
              ...cue.style,
              mode: command.mode,
              ...(command.animation ? { animation: command.animation } : {}),
            };
          }
        } else if (command.action === "setZoom") {
          const zoom = d.elements.find(effect => effect.id === "auto-zoom" && effect.kind === "zoom");
          if (!zoom) fail("This cut has no suggested zoom.", 409);
          zoom.enabled = command.enabled;
        } else if (command.action === "setCaptionPosition") {
          if (!d.tracks.length) fail("There are no captions to move.", 409);
          for (const t of d.tracks) {
            t.style = { ...t.style, position: command.position };
            for (const cue of t.cues)
              if (cue.style?.position) cue.style = { ...cue.style, position: command.position };
          }
        } else {
          d.mix.removeMusic = true;
        }
      }
      if (action === "mix") d.mix = { ...d.mix, ...mix.parse(input) };
      if (action === "thumbnail") d.thumbnail = thumbnail.parse(input);
      if (action === "captions") {
        const current = d.tracks.find((t) => t.id === item);
        if (!current && method !== "PUT") return missing();
        if (method === "PATCH" && current) changeTrack(current, input);
        else {
          d.tracks = d.tracks.filter((t) => t.id !== item);
          if (method === "PUT")
            d.tracks.push({ ...track.parse(input), id: id.parse(item) });
        }
      }
      d = validate(draft.parse(d));
      await accessAssets(uid, p, d, tx);
      const info = {
        revisionId: ref.id,
        version: version + 1,
        createdAt: Date.now(),
      };
      tx.create(ref, { ...info, edit: d });
      tx.set(head, info);
      return reply({ ...info, edit: d }, 200, info.version);
    });
  } catch (e) {
    if (e instanceof ProjectError || e instanceof AccountApiError)
      return reply({ error: e.message }, e.status);
    if (e instanceof z.ZodError)
      return reply({ error: "Invalid editor fields." }, 400);
    return reply({ error: "Editor service unavailable." }, 502);
  }
}
