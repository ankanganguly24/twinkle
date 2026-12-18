import "server-only";
import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionToken, sameOrigin } from "../account/auth-routes";
import { getIdentity, AccountApiError } from "../account/firebase-api";
import { ProjectError } from "../projects/project-service";
import { resourceId } from "../projects/project-schema";
import { projectStore } from "../projects/project-store";
import {
  uploadSchema,
  reserveUpload,
  publicMedia,
  provider,
  MAX_BYTES,
  MAX_STORAGE,
  checkSecret,
} from "./media-store";
import { enqueue, processing, runEditorJob } from "../editor/jobs";
import { hostedTranscriptionAvailable } from "../editor/hosted-transcription";
import { ownedMedia, listMedia, removeMedia } from "./media-lifecycle";
import { maintainMedia, runProbe } from "./media-worker";
import { importMedia, importSchema } from "./media-import";
import { parse, body, key } from "../projects/project-routes";

const headers = { "Cache-Control": "no-store" };
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers });
function scheduleProbe(jobId: string) {
  after(() => runProbe(jobId));
}

type Action =
  | "assets"
  | "upload"
  | "uploadGet"
  | "complete"
  | "playback"
  | "delete"
  | "job"
  | "cancel"
  | "retry"
  | "process"
  | "capabilities"
  | "usage"
  | "estimate"
  | "import";
export async function handleMedia(
  request: NextRequest,
  action: Action,
  projectId?: string,
  id?: string,
) {
  try {
    if (request.method !== "GET" && !sameOrigin(request))
      throw new ProjectError(403, "Origin not allowed.");
    const { uid } = await getIdentity(getSessionToken(request));
    if (projectId !== undefined) parse(resourceId, projectId);
    if (id !== undefined) parse(resourceId, id);
    const db = projectStore();
    const project = projectId ?? "";
    const item = id ?? "";
    if (action === "capabilities")
      return reply({
        uploads:
          !!process.env.UPLOADTHING_TOKEN &&
          process.env.UPLOADTHING_PRIVATE_ENABLED === "1",
        publicUploads:
          !!process.env.UPLOADTHING_TOKEN &&
          process.env.UPLOADTHING_PUBLIC_ENABLED === "1",
        hostedTranscription: hostedTranscriptionAvailable(),
        operations: [
          "inspect_media",
          "generate_captions",
          "suggest_cuts",
          ...(process.env.WHISPER_MODEL_DIR || hostedTranscriptionAvailable() ? ["transcribe"] : []),
          ...(process.env.EDITOR_OUTPUT_DIR || process.env.VERCEL === "1" ? ["clean_audio"] : []),
        ],
        maxFileBytes: MAX_BYTES,
        maxDurationMs: 180000,
        retentionDays: 7,
      });
    if (action === "usage") {
      const quota = await db.collection("mediaQuotas").doc(uid).get();
      return reply({
        usedBytes: quota.get("bytes") ?? 0,
        maxBytes: MAX_STORAGE,
      });
    }
    if (action === "estimate") {
      const input = parse(
        z.strictObject({ size: z.number().int().positive().max(MAX_BYTES) }),
        await body(request),
      );
      return reply({ bytes: input.size, maxBytes: MAX_STORAGE });
    }
    if (action === "assets") {
      const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
      if (cursor) parse(resourceId, cursor);
      return reply(await listMedia(uid, project, cursor));
    }
    if (action === "upload") {
      const input = parse(
        z.union([
          uploadSchema,
          z.strictObject({
            file: uploadSchema,
            publicConsent: z.literal(true),
          }),
        ]),
        await body(request),
      );
      const isPublic = "file" in input;
      return reply(
        {
          upload: await reserveUpload(
            uid,
            project,
            isPublic ? input.file : input,
            key(request),
            undefined,
            isPublic ? "public" : "private",
          ),
          endpoint: isPublic ? "publicMedia" : "privateMedia",
        },
        201,
      );
    }
    if (action === "import") {
      const input = parse(importSchema, await body(request));
      return reply(await importMedia(uid, project, input, key(request)), 202);
    }
    if (["uploadGet", "complete", "playback", "delete"].includes(action)) {
      const record = await ownedMedia(uid, project, item);
      if (action === "delete")
        return reply({ deleted: await removeMedia(item, uid, project) }, 202);
      if (
        record.state === "expired" ||
        record.state === "deleting" ||
        record.expiresAt <= Date.now()
      )
        throw new ProjectError(410, "Media expired.");
      if (action === "uploadGet") return reply(publicMedia(item, record));
      if (action === "complete") {
        if (record.state === "reserved")
          throw new ProjectError(409, "Awaiting verified upload callback.");
        if (record.state === "processing" && record.jobId) scheduleProbe(record.jobId);
        return reply(publicMedia(item, record));
      }
      if (record.state !== "ready" || !record.key)
        throw new ProjectError(409, "Media is not ready.");
      const seconds = Math.min(
        300,
        Math.floor((record.expiresAt - Date.now()) / 1000),
      );
      if (seconds < 1) throw new ProjectError(410, "Media expired.");
      const { ufsUrl } = await provider().generateSignedURL(record.key, {
        expiresIn: seconds,
      });
      return reply({
        url: ufsUrl,
        expiresAt: Date.now() + seconds * 1000,
        mediaExpiresAt: record.expiresAt,
      });
    }
    if (action === "process") {
      const payload = await body(request);
      if (payload?.operation !== "inspect_media") {
        const input = parse(processing, payload);
        const job = await enqueue(uid, project, input, key(request), "process");
        after(() => runEditorJob(job.jobId));
        return reply({ jobId: job.jobId, exportId: job.exportId, state: job.state }, 202);
      }
      const input = parse(
        z.strictObject({
          operation: z.literal("inspect_media"),
          assetId: resourceId,
        }),
        payload,
      );
      const record = await ownedMedia(uid, project, input.assetId);
      if (record.expiresAt <= Date.now())
        throw new ProjectError(410, "Media expired.");
      if (!record.jobId) throw new ProjectError(409, "Upload is not complete.");
      if (record.state === "processing") scheduleProbe(record.jobId);
      return reply({ jobId: record.jobId }, 202);
    }
    const jobRef = db.collection("mediaJobs").doc(item);
    if (action === "job") {
      const [parent, snapshot] = await Promise.all([
        db
          .collection("accounts")
          .doc(uid)
          .collection("projects")
          .doc(project)
          .get(),
        jobRef.get(),
      ]);
      const job = snapshot.data();
      if (
        !parent.exists ||
        !job ||
        job.uid !== uid ||
        job.projectId !== project
      )
        throw new ProjectError(404, "Job not found.");
      return reply({
        id: item,
        state: job.state,
        progress: job.progress,
        assetId: job.assetId,
        errorCode: job.errorCode ?? null,
      });
    }
    const result = await db.runTransaction(async (tx) => {
      const [parent, snapshot] = await Promise.all([
        tx.get(
          db
            .collection("accounts")
            .doc(uid)
            .collection("projects")
            .doc(project),
        ),
        tx.get(jobRef),
      ]);
      const job = snapshot.data();
      if (
        !parent.exists ||
        !job ||
        job.uid !== uid ||
        job.projectId !== project
      )
        throw new ProjectError(404, "Job not found.");
      const media = await tx.get(
        db.collection("mediaRecords").doc(job.assetId),
      );
      if (action === "cancel" && ["queued", "running"].includes(job.state)) {
        tx.update(jobRef, { state: "canceled", updatedAt: Date.now() });
        if (!job.editor && media.exists && media.get("state") === "processing")
          tx.update(media.ref, { state: "failed" });
        return { id: item, state: "canceled" };
      }
      if (action === "retry") {
        if (
          !["failed", "canceled"].includes(job.state) ||
          job.attempts >= 3 ||
          !media.exists ||
          media.get("expiresAt") <= Date.now() ||
          (job.editor
            ? media.get("state") !== "ready" ||
              job.sourceExpiresAt <= Date.now()
            : media.get("state") !== "failed")
        )
          throw new ProjectError(409, "Job cannot be retried.");
        tx.update(jobRef, {
          state: "queued",
          progress: 0,
          updatedAt: Date.now(),
          errorCode: null,
        });
        if (!job.editor) tx.update(media.ref, { state: "processing" });
        return { id: item, state: "queued" };
      }
      return {
        id: item,
        state: job.state,
        progress: job.progress,
        assetId: job.assetId,
        errorCode: job.errorCode ?? null,
      };
    });
    if (action === "retry" && result.state === "queued")
      after(async () => {
        const job = await jobRef.get();
        if (job.get("editor")) await runEditorJob(item);
        else await runProbe(item);
      });
    return reply(result, action === "retry" ? 202 : 200);
  } catch (error) {
    if (error instanceof z.ZodError)
      return reply({ error: "Invalid processing fields." }, 400);
    if (error instanceof ProjectError || error instanceof AccountApiError)
      return reply({ error: error.message }, error.status);
    return reply({ error: "Media service unavailable." }, 502);
  }
}
export async function handleMaintenance(request: NextRequest) {
  if (
    !checkSecret(
      request.headers.get("authorization"),
      (process.env.MEDIA_MAINTENANCE_SECRET?.length ?? 0) >= 32
        ? "Bearer " + process.env.MEDIA_MAINTENANCE_SECRET
        : undefined,
    )
  )
    return reply({ error: "Unauthorized." }, 401);
  try {
    return reply(await maintainMedia());
  } catch {
    return reply({ error: "Maintenance unavailable." }, 502);
  }
}
