import "server-only";
import { z } from "zod";
import { createHmac, randomUUID } from "node:crypto";
import { join, isAbsolute, resolve, sep } from "node:path";
import { mkdir, rm, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { tmpdir } from "node:os";
import { NextResponse, type NextRequest } from "next/server";
import type { Transaction } from "firebase-admin/firestore";
import { unlockHdExport } from "../pricing/wallet-store";
import { projectStore } from "../projects/project-store";
import {
  mediaRef,
  projectRef,
  digest,
  readMedia,
  provider,
  RETENTION,
  checkSecret,
  type MediaRecord,
} from "../media/media-store";
import {
  id,
  draft,
  duration,
  validate,
  fail,
  type Edit,
  style,
} from "./schema";
import { produce } from "./render";
import { hostedTranscriptionAvailable } from "./hosted-transcription";
import { fastFitnessTip } from "./auto-edit-schema";
import { analysisSchema, assembleFirstCut, suggestFirstCut } from "./first-cut";
import { planCut } from "./cut-planner";
import { cloudInputLimit, cloudOutputSchema, loadCloudRange, saveCloudOutput, usesCloudOutput, type CloudOutput } from "./cloud-output";
export const formats = [
  "mp4",
  "srt",
  "vtt",
  "thumbnail",
  "overlay",
  "wav",
] as const;
const options = z.strictObject({
  revisionId: id,
  format: z.enum(formats).default("mp4"),
  resolution: z.enum(["360p", "720p", "1080p"]).default("720p"),
  fps: z
    .union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)])
    .default(30),
  preset: z.enum(["draft", "standard", "quality"]).default("standard"),
  trackId: id.optional(),
  burnCaptions: z.boolean().default(true),
  clean: z.boolean().default(false),
  musicFree: z.boolean().default(false),
  original: z.boolean().default(false),
});
export const processing = z.strictObject({
  operation: z.enum([
    "transcribe",
    "generate_captions",
    "suggest_cuts",
    "clean_audio",
    "auto_edit",
  ]),
  assetId: id,
  revisionId: id.optional(),
  autoEdit: z.strictObject({
    templateId: z.literal(fastFitnessTip.id),
    templateVersion: z.literal(fastFitnessTip.version),
    baseVersion: z.int().nonnegative(),
    allowAI: z.boolean().default(false),
  }).optional(),
  options: z
    .strictObject({
      speechAnalysis: z.boolean(),
      allowCloudTranscription: z.boolean(),
      noiseReduction: z.number().min(0).max(1),
      normalize: z.boolean(),
      style,
      emphasis: z.boolean(),
      emoji: z.boolean(),
    })
    .partial()
    .default({}),
}).refine(input => (input.operation === "auto_edit") === Boolean(input.autoEdit));
export type Options = z.infer<typeof options>;
export type Processing = z.infer<typeof processing>;
export async function accessAssets(
  uid: string,
  p: string,
  d: Edit,
  tx: Transaction,
) {
  const refs = [
    ...new Set(
      [
        ...d.clips.map((c) => c.assetId),
        ...d.elements.filter((e) => e.enabled !== false).map((e) => e.assetId),
        d.thumbnail?.assetId,
      ].filter((s): s is string => !!s),
    ),
  ];
  if (refs.length > 20) fail("Too many sources.");
  const result = new Map<string, MediaRecord>();
  await Promise.all(
    refs.map(async (a) => {
      const snap = await tx.get(mediaRef(a));
      if (!snap.exists) return fail("Asset not found.", 404);
      const r = readMedia(snap.data());
      if (r.uid !== uid) fail("Asset not found.", 404);
      if (r.projectId !== p) {
        const lib = await tx.get(
          projectStore()
            .collection("accounts")
            .doc(uid)
            .collection("library")
            .doc(a),
        );
        if (
          !lib.exists ||
          lib.get("projectId") !== r.projectId ||
          !(await tx.get(projectRef(uid, r.projectId))).exists
        )
          fail("Asset not found.", 404);
      }
      if (
        r.expiresAt <= Date.now() ||
        ["expired", "deleting"].includes(r.state)
      )
        fail("Asset expired.", 410);
      if (r.state !== "ready" || !r.key || !r.durationMs)
        fail("Asset not ready.", 409);
      for (const c of d.clips)
        if (
          c.assetId === a &&
          (!r.type.startsWith("video/") || c.endMs > (r.durationMs ?? 0))
        )
          fail("Invalid source range.");
      for (const e of d.elements)
        if (e.assetId === a && e.enabled !== false) {
          const expected = ["music", "effects", "voice"].includes(e.kind)
            ? "audio/"
            : e.kind === "b-roll"
              ? "video/"
              : "image/";
          if (!r.type.startsWith(expected)) fail("Wrong media type.");
        }
      if (d.thumbnail?.assetId === a && !r.type.startsWith("image/"))
        fail("Expected image.");
      result.set(a, r);
    }),
  );
  return result;
}
function root() {
  const cloud = usesCloudOutput();
  const dir = cloud ? join(tmpdir(), "twinkle-outputs") : process.env.EDITOR_OUTPUT_DIR;
  if (
    !dir ||
    (cloud && (!process.env.UPLOADTHING_TOKEN || !(process.env.UPLOADTHING_PUBLIC_ENABLED === "1" || process.env.UPLOADTHING_PRIVATE_ENABLED === "1"))) ||
    !isAbsolute(dir) ||
    (resolve(dir) + sep).startsWith(resolve("public") + sep) ||
    !process.env.MEDIA_MAINTENANCE_SECRET ||
    process.env.MEDIA_MAINTENANCE_SECRET.length < 32
  )
    return fail("Private render storage unavailable.", 503);
  return dir;
}
const jobs = () => projectStore().collection("mediaJobs");
const renders = () => projectStore().collection("editorOutputs");
export async function enqueue(
  uid: string,
  p: string,
  input: unknown,
  k: string,
  kind: string,
) {
  const processInput = kind === "process" ? processing.parse(input) : null;
  const opts = processInput ? null : options.parse(input);
  if (opts || processInput?.operation === "clean_audio") root();
  if (
    opts &&
    (opts.format === "wav" ||
      (opts.original && kind !== "previews") ||
      (opts.clean && opts.format === "overlay") ||
      (kind === "previews" && (opts.format !== "mp4" || opts.resolution === "1080p")))
  )
    fail();
  if (
    (processInput?.operation === "transcribe" || processInput?.operation === "auto_edit") &&
    !process.env.WHISPER_MODEL_DIR
  ) {
    if (!hostedTranscriptionAvailable()) fail("Speech recognition unavailable.", 503);
    if (!processInput.options.allowCloudTranscription) fail("Hosted audio transcription requires your permission.", 403);
  }
  const project = projectRef(uid, p),
    db = projectStore();
  const jobId = digest(JSON.stringify([uid, p, kind, k])),
    ref = jobs().doc(jobId);
  const fingerprint = digest(JSON.stringify([opts, processInput]));
  return db.runTransaction(async (tx) => {
    if (!(await tx.get(project)).exists) fail("Project not found.", 404);
    const old = await tx.get(ref);
    const result = {
      jobId,
      exportId: jobId,
      state: old.get("state") ?? "queued",
      firstCutExport: old.get("firstCutExport") === true,
    };
    if (old.exists) {
      if (old.get("fingerprint") !== fingerprint) fail("Key conflict.", 409);
      return result;
    }
    const auto = processInput?.autoEdit;
    const head = auto ? await tx.get(project.collection("editor").doc("head")) : null;
    if (auto && Number(head?.get("version") ?? 0) !== auto.baseVersion) fail("Stale revision.", 412);
    const revisionId = opts?.revisionId ?? (head ? head.get("revisionId") : processInput?.revisionId);
    const revision = revisionId
      ? await tx.get(project.collection("revisions").doc(revisionId))
      : null;
    if (revision && !revision.exists) fail("Revision not found.", 404);
    let edit = draft.parse(revision?.get("edit") ?? { clips: [] });
    if (processInput) {
      const a = await tx.get(mediaRef(processInput.assetId));
      if (!a.exists || a.get("uid") !== uid || a.get("projectId") !== p)
        fail("Asset not found.", 404);
      if (auto && (Number(a.get("durationMs")) > 90000 || Number(a.get("size")) > 256 * 1024 ** 2))
        fail("Choose a clip of up to 90 seconds and 256 MB.", 413);
      if (
        !auto && revision &&
        !edit.clips.some((c) => c.assetId === processInput.assetId)
      )
        fail();
      edit = draft.parse({
        clips: [
          {
            id: "original",
            assetId: processInput.assetId,
            startMs: 0,
            endMs: a.get("durationMs"),
          },
        ],
      });
    }
    if (
      processInput &&
      ["generate_captions", "suggest_cuts"].includes(processInput.operation)
    ) {
      const transcript = await tx.get(
        project.collection("transcripts").doc(processInput.assetId),
      );
      if (!transcript.exists) fail("Transcription required.", 409);
      if (transcript.get("expiresAt") <= Date.now())
        fail("Transcript expired.", 410);
    }
    if (!duration(edit)) fail("Empty revision.");
    const assets = await accessAssets(uid, p, validate(edit), tx);
    const sourceLimit = usesCloudOutput() ? cloudInputLimit : 1024 ** 3;
    if (Array.from(assets.values()).reduce((bytes, a) => bytes + a.size, 0) > sourceLimit)
      fail("Source size exceeds render limit.", 413);
    const sourceExpiresAt = Math.min(
      ...Array.from(assets.values(), (a) => a.expiresAt),
    );
    if (opts?.trackId && !edit.tracks.some((t) => t.id === opts.trackId))
      fail("Track not found.", 404);
    if (
      opts &&
      ["srt", "vtt", "overlay"].includes(opts.format) &&
      !edit.tracks.length
    )
      fail("Caption track required.");
    if (opts?.original) {
      const c = edit.clips[0];
      edit = draft.parse({
        clips: [{ ...c, startMs: 0, endMs: assets.get(c.assetId)?.durationMs }],
      });
    }
    const quota = db.collection("editorLimits").doc(uid),
      limit = await tx.get(quota),
      now = Date.now();
    const fresh = !limit.exists || now - limit.get("start") >= 3600000;
    if (!fresh && limit.get("count") >= 30) fail("Job limit reached.", 429);
    if (kind === "exports" && opts?.format === "mp4" && opts.resolution === "1080p" &&
        !await unlockHdExport(tx, uid, p, opts.revisionId))
      fail("You need more tokens to unlock 1080p for this edit. You can still export at 720p.", 402);
    tx.set(quota, {
      start: fresh ? now : limit.get("start"),
      count: fresh ? 1 : limit.get("count") + 1,
    });
    const firstCutExport = kind === "exports" && opts?.format === "mp4" && Boolean(edit.firstCut);
    const data = {
      uid,
      projectId: p,
      assetId: edit.clips[0].assetId,
      revisionId: revisionId ?? null,
      operation: processInput?.operation ?? kind,
      state: "queued",
      progress: 0,
      attempts: 0,
      createdAt: now,
      sourceExpiresAt,
      fingerprint,
      ...(firstCutExport && { firstCutExport: true }),
      editor: true,
    };
    tx.create(ref, data);
    tx.create(renders().doc(jobId), {
      edit,
      opts,
      processInput,
      expiresAt: sourceExpiresAt,
    });
    tx.create(project.collection("exports").doc(jobId), {
      createdAt: now,
      kind,
      ...(auto ? { stage: "first-cut" } : {}),
      revisionId: revisionId ?? null,
    });
    return { ...result, firstCutExport };
  });
}
function signature(uid: string, p: string, item: string, expires: number) {
  root();
  return createHmac("sha256", process.env.MEDIA_MAINTENANCE_SECRET ?? "")
    .update(JSON.stringify([uid, p, item, expires]))
    .digest("hex");
}
const headers = { "Cache-Control": "private, no-store" };
export async function exportInfo(
  req: NextRequest,
  uid: string,
  p: string,
  item?: string,
) {
  const col = projectRef(uid, p).collection("exports");
  if (!item) {
    let query = col
      .orderBy("createdAt", "desc")
      .orderBy("__name__", "desc")
      .limit(51);
    const cursor = req.nextUrl.searchParams.get("cursor");
    if (cursor) {
      const last = await col.doc(id.parse(cursor)).get();
      if (!last.exists) fail();
      query = query.startAfter(last);
    }
    const page = await query.get();
    const exports = await Promise.all(
      page.docs.slice(0, 50).map(async (x) => {
        const j = await jobs().doc(x.id).get();
        return {
          id: x.id,
          ...x.data(),
          state:
            (j.get("expiresAt") ?? j.get("sourceExpiresAt")) <= Date.now()
              ? "expired"
              : j.get("state"),
          format: j.get("format") ?? null,
        };
      }),
    );
    return NextResponse.json(
      { exports, nextCursor: page.size > 50 ? page.docs[49].id : null },
      { headers },
    );
  }
  const j = await jobs().doc(item).get();
  if (
    !j.exists ||
    !j.get("editor") ||
    j.get("uid") !== uid ||
    j.get("projectId") !== p
  )
    fail("Export not found.", 404);
  const expiresAt = Number(j.get("expiresAt") ?? j.get("sourceExpiresAt"));
  if (expiresAt <= Date.now()) fail("Export expired.", 410);
  const cloudSize = z.int().positive().safeParse(j.get("cloudBytes")).data;
  const ready = j.get("state") === "succeeded" && (j.get("file") || cloudSize);
  const until = Math.min(Date.now() + 300000, expiresAt);
  const q = req.nextUrl.searchParams;
  if (q.has("download")) {
    const expiry = Number(q.get("until"));
    if (
      !ready ||
      !Number.isSafeInteger(expiry) ||
      expiry <= Date.now() ||
      !checkSecret(q.get("download"), signature(uid, p, item, expiry))
    )
      fail("Download expired.", 403);
    const local = cloudSize ? null : join(root(), id.parse(j.get("file")));
    const size = local ? (await stat(local)).size : cloudSize ?? 0;
    const range = req.headers.get("range"),
      match = range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = Number(match?.[1] ?? 0),
      end = Math.min(size - 1, Number(match?.[2] || size - 1));
    if (range && (!match || start > end))
      return new NextResponse(null, {
        status: 416,
        headers: { ...headers, "Content-Range": "bytes */" + size },
      });
    if (cloudSize && end - start + 1 > 3 * 1024 ** 2) fail("Request this download in ranges of at most 3 MiB.", 413);
    const bytes = local
      ? Readable.toWeb(createReadStream(local, { start, end })) as ReadableStream<Uint8Array>
      : await loadCloudRange(cloudOutputSchema.parse((await renders().doc(item).get()).get("cloud")), start, end);
    return new Response(
      bytes,
      {
        status: range ? 206 : 200,
        headers: {
          ...headers,
          "Accept-Ranges": "bytes",
          "Content-Type": j.get("mime"),
          "Content-Length": String(end - start + 1),
          ...(range
            ? { "Content-Range": "bytes " + start + "-" + end + "/" + size }
            : {}),
          "Content-Disposition":
            'inline; filename="twinkle.' + j.get("extension") + '"',
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  }
  return NextResponse.json(
    {
      id: item,
      state: j.get("state"),
      revisionId: j.get("revisionId"),
      format: j.get("format") ?? null,
      expiresAt,
      progress: j.get("progress"),
      errorCode: j.get("errorCode") ?? null,
      result: j.get("result") ?? null,
      ...(ready
        ? {
            downloadUrl:
              req.nextUrl.pathname +
              "?until=" +
              until +
              "&download=" +
              signature(uid, p, item, until),
            downloadExpiresAt: until,
            ...(cloudSize && { downloadBytes: cloudSize }),
          }
        : {}),
    },
    { headers },
  );
}
export async function runEditorJob(jobId: string) {
  const db = projectStore(),
    ref = jobs().doc(jobId),
    output = renders().doc(jobId),
    lease = randomUUID();
  const work = await db.runTransaction(async (tx) => {
    const j = await tx.get(ref),
      o = await tx.get(output);
    if (
      !o.exists ||
      !(
        j.get("state") === "queued" ||
        (j.get("state") === "running" && j.get("leaseUntil") <= Date.now())
      )
    )
      return;
    const uid = String(j.get("uid")),
      p = String(j.get("projectId"));
    if (
      j.get("attempts") >= 3 ||
      o.get("expiresAt") <= Date.now() ||
      !(await tx.get(projectRef(uid, p))).exists
    ) {
      tx.update(ref, { state: "failed", errorCode: "UNAVAILABLE" });
      return;
    }
    tx.update(ref, {
      state: "running",
      lease,
      leaseUntil: Date.now() + 600000,
      attempts: j.get("attempts") + 1,
      progress: 10,
    });
    return {
      uid,
      p,
      assetId: String(j.get("assetId")),
      edit: draft.parse(o.get("edit")),
      opts: options.nullable().parse(o.get("opts")),
      processInput: processing.nullable().parse(o.get("processInput")),
      expires: z.number().parse(o.get("expiresAt")),
    };
  });
  if (!work) return;
  let filePath: string | undefined;
  let cloud: CloudOutput | undefined;
  let stage = "source-validation";
  try {
    const assets = await db.runTransaction((tx) =>
      accessAssets(work.uid, work.p, work.edit, tx),
    );
    if (work.opts || work.processInput?.operation === "clean_audio") {
      if (usesCloudOutput() && [...assets.values()].reduce((total, asset) => total + asset.size, 0) > cloudInputLimit)
        fail("The combined source files exceed the hosted render limit.", 413);
      await mkdir(root(), { recursive: true, mode: 0o700 });
      filePath = join(root(), lease);
    }
    const auto = work.processInput?.autoEdit;
    stage = "processing";
    let result;
    if (auto && work.processInput) {
      const transcripts = projectRef(work.uid, work.p).collection("transcripts");
      const existing = await transcripts.doc(work.assetId).get();
      const cached = analysisSchema.safeParse(existing.data());
      let analysis = cached.success && cached.data.silences && existing.get("expiresAt") > Date.now() ? cached.data : null;
      if (!analysis) {
        analysis = analysisSchema.parse((await produce({
          ...work, processInput: { operation: "transcribe", assetId: work.assetId, options: work.processInput.options },
        }, assets)).result);
        const checkpoint = { ...analysis, assetId: work.assetId, expiresAt: work.expires };
        const saved = await db.runTransaction(async tx => {
          const job = await tx.get(ref);
          if (job.get("state") !== "running" || job.get("lease") !== lease || work.expires <= Date.now()) return false;
          await accessAssets(work.uid, work.p, work.edit, tx);
          tx.set(transcripts.doc(work.assetId), checkpoint);
          tx.set(transcripts.doc("latest"), checkpoint);
          tx.update(ref, { progress: 55 });
          return true;
        });
        if (!saved) return;
      }
      const bank = suggestFirstCut(analysis);
      const plan = await planCut(work.uid, analysis, bank, auto.allowAI);
      const edit = assembleFirstCut(work.assetId, duration(work.edit), analysis, bank, plan.ids, plan.kind);
      result = { result: { edit, baseVersion: auto.baseVersion } };
    } else {
      result = await produce(work, assets, filePath);
    }
    stage = "output-storage";
    if (filePath && usesCloudOutput()) cloud = await saveCloudOutput(filePath, jobId);
    stage = "result-persistence";
    const saved = await db.runTransaction(async (tx) => {
      const j = await tx.get(ref);
      if (j.get("state") !== "running" || j.get("lease") !== lease)
        return false;
      if (work.expires <= Date.now()) fail("Expired.", 410);
      await accessAssets(work.uid, work.p, work.edit, tx);
      const expiresAt =
        work.opts && j.get("operation") === "exports"
          ? Date.now() + RETENTION
          : work.expires;
      if (work.processInput?.operation === "transcribe") {
        const col = projectRef(work.uid, work.p).collection("transcripts");
        const data = { ...result.result, assetId: work.assetId, expiresAt };
        tx.set(col.doc(work.assetId), data, { merge: true });
        tx.set(col.doc("latest"), data);
      }
      tx.update(ref, {
        ...result,
        state: "succeeded",
        progress: 100,
        expiresAt,
        ...(cloud ? { cloudBytes: cloud.size } : filePath ? { file: lease } : {}),
      });
      tx.set(
        output,
        { expiresAt, ...(cloud ? { cloud } : filePath ? { file: lease } : {}) },
        { merge: true },
      );
      return true;
    });
    if (saved) {
      if (cloud) cloud = undefined;
      else filePath = undefined;
    }
  } catch {
    console.warn("Editor job failed", stage);
    await db.runTransaction(async (tx) => {
      const j = await tx.get(ref);
      if (j.get("state") === "running" && j.get("lease") === lease)
        tx.update(ref, {
          state: "failed",
          errorCode: "EDITOR_PROCESSING_FAILED",
          progress: 0,
        });
    });
  } finally {
    if (cloud) {
      try { await provider().deleteFiles(cloud.key); }
      catch { console.warn("Could not remove an incomplete render output"); }
    }
    if (filePath) await rm(filePath, { force: true });
  }
}
export async function cleanOutputs() {
  const page = await renders()
    .where("expiresAt", "<=", Date.now())
    .limit(20)
    .get();
  for (const doc of page.docs) {
    const cloud = cloudOutputSchema.safeParse(doc.get("cloud"));
    if (cloud.success && !(await provider().deleteFiles(cloud.data.key)).success) continue;
    if (doc.get("file"))
      await rm(join(root(), id.parse(doc.get("file"))), { force: true });
    await projectStore().runTransaction(async (tx) => {
      const current = await tx.get(doc.ref);
      if (!current.exists || current.get("expiresAt") > Date.now()) return;
      const job = jobs().doc(doc.id);
      const detail = await tx.get(job);
      if (detail.get("operation") === "transcribe") {
        const col = projectRef(
          detail.get("uid"),
          detail.get("projectId"),
        ).collection("transcripts");
        const transcripts = await tx.getAll(
          col.doc(detail.get("assetId")),
          col.doc("latest"),
        );
        for (const entry of transcripts)
          if (entry.exists && entry.get("expiresAt") <= Date.now())
            tx.delete(entry.ref);
      }
      tx.update(job, { state: "expired", result: null });
      tx.delete(doc.ref);
    });
  }
}
