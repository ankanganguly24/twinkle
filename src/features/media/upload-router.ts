import "server-only";
import { after } from "next/server";
import { createUploadthing, UTFiles, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { z } from "zod";
import { getSessionToken, sameOrigin } from "../account/auth-routes";
import { getIdentity } from "../account/firebase-api";
import { verifyReservation, finishUpload, provider } from "./media-store";
import { resourceId } from "../projects/project-schema";
import { verifyMobile } from "./mobile-upload";
import { runProbe } from "./media-worker";

const f = createUploadthing();
function createMediaRoute(visibility: "private" | "public") {
  return f({
    blob: {
      maxFileSize: "256MB",
      maxFileCount: 1,
      ...(visibility === "private" ? { acl: "private" as const } : {}),
    },
  })
    .input(
      z.strictObject({
        projectId: resourceId,
        uploadId: z.string().regex(/^[a-f0-9]{64}$/),
      }),
    )
    .middleware(async ({ req, input, files }) => {
      try {
        if (!sameOrigin(req) || files.length !== 1) throw new Error();
        provider();
        const file = files[0];
        const grant = req.headers.get("x-twinkle-upload-grant");
        const uid = grant
          ? await verifyMobile(
              grant,
              input.projectId,
              input.uploadId,
              file.size,
              file.type,
              visibility,
            )
          : (await getIdentity(getSessionToken(req))).uid;
        if (!grant) await verifyReservation(
          uid,
          input.projectId,
          input.uploadId,
          file.size,
          file.type,
          visibility,
        );
        return {
          uid,
          projectId: input.projectId,
          uploadId: input.uploadId,
          [UTFiles]: [{ ...file, customId: input.uploadId }],
        };
      } catch {
        throw new UploadThingError("Upload not authorized.");
      }
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const result = await finishUpload(metadata.uid, metadata.projectId, metadata.uploadId, file).catch(async () => {
        // The reservation may have expired or been canceled during transfer.
        await provider().deleteFiles(file.key);
        throw new UploadThingError("Upload could not be registered.");
      });
      after(() => runProbe(result.jobId));
      return result;
    });
}
export const mediaRouter = {
  privateMedia: createMediaRoute("private"),
  publicMedia: createMediaRoute("public"),
} satisfies FileRouter;
export type MediaRouter = typeof mediaRouter;
