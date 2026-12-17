import { editorWorkflow } from "./support/editor-workflow";
import { test, expect } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify, parseEnv } from "node:util";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { UTApi } from "uploadthing/server";

test.skip(
  process.env.TWINKLE_TEST_LIVE_UPLOADTHING !== "1",
  "Explicit live test opt-in required",
);

test("real public upload, ownership, inspection, playback and cleanup", async ({
  page,
  request,
}) => {
  if (
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1" ||
    !process.env.FIRESTORE_EMULATOR_HOST ||
    !process.env.FIREBASE_AUTH_EMULATOR_HOST ||
    !process.env.FFMPEG_PATH ||
    !process.env.FFPROBE_PATH
  )
    throw new Error(
      "Live tests require isolated Firebase emulators and local media tools.",
    );
  const env = parseEnv(await readFile(".env.local", "utf8"));
  if (
    !env.UPLOADTHING_TOKEN ||
    !env.MEDIA_MAINTENANCE_SECRET ||
    env.UPLOADTHING_PUBLIC_ENABLED !== "1"
  )
    throw new Error("Local UploadThing configuration is required.");
  const app =
    getApps().find((item) => item.name === "live-test") ??
    initializeApp({ projectId: "demo-twinkle" }, "live-test");
  const db = getFirestore(app);
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const authUrl =
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle";
  async function account(address: string) {
    const response = await request.post(authUrl, {
      data: { email: address, password, returnSecureToken: true },
    });
    if (!response.ok()) throw new Error("Emulator sign-up failed.");
    const data = await response.json();
    return {
      uid: String(data.localId),
      headers: { Authorization: "Bearer " + String(data.idToken) },
    };
  }
  const owner = await account(email);
  const stranger = await account(randomUUID() + "@example.test");
  await db.collection("profiles").doc(owner.uid).set({
    name: "API test",
    niche: "Fitness",
    format: "Talking head",
    language: "English",
  });
  const project = await request.post("/api/projects", {
    headers: { ...owner.headers, "Idempotency-Key": randomUUID() },
    data: { title: "API edge cases" },
  });
  expect(project.status()).toBe(201);
  const projectId = String((await project.json()).id);
  const path = "/api/projects/" + projectId + "/uploads";
  const headers = { ...owner.headers, "Idempotency-Key": randomUUID() };
  const file = {
    name: "edge.mp4",
    type: "video/mp4",
    size: 1024,
    purpose: "source",
  };
  expect((await request.post(path, { data: file })).status()).toBe(401);
  expect(
    (
      await request.post(path, {
        headers: { ...stranger.headers, "Idempotency-Key": randomUUID() },
        data: { file, publicConsent: true },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.post(path, {
        headers,
        data: { file, publicConsent: false },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(path, {
        headers,
        data: { file: { ...file, size: 0 }, publicConsent: true },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(path, {
        headers,
        data: { file: { ...file, type: "text/plain" }, publicConsent: true },
      })
    ).status(),
  ).toBe(400);

  const directory = await mkdtemp(join(tmpdir(), "twinkle-live-test-"));
  let cleanup: string | undefined;
  let rawUrl: string | undefined;
  let providerKey: string | undefined;
  let expectedHash: string | undefined;
  try {
    const speech = process.env.TWINKLE_SYNTHETIC_SPEECH;
    test.setTimeout(360000);
    const video = join(directory, "twinkle-test-" + randomUUID() + ".mp4");
    await promisify(execFile)(
      process.env.FFMPEG_PATH,
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=blue:s=160x240:r=10",
        ...(speech ? ["-i", speech, "-c:a", "aac"] : []),
        "-t",
        speech ? "5" : "1",
        "-c:v",
        "mpeg4",
        video,
      ],
      { timeout: 20000 },
    );
    expectedHash = createHash("sha256")
      .update(await readFile(video))
      .digest("hex");
    let uploadId: string, uploadedProject: string;
    if (speech) {
      const bytes = await readFile(video);
      const name = "twinkle-test-" + randomUUID() + ".mp4";
      const metadata = { name, size: bytes.length, type: "video/mp4" };
      const reserve = await request.post(path, {
        headers,
        data: { file: { ...metadata, purpose: "source" }, publicConsent: true },
      });
      expect(reserve.status()).toBe(201);
      uploadId = String((await reserve.json()).upload.id);
      uploadedProject = projectId;
      cleanup = path + "/" + uploadId;
      const signed = await request.post(
        "/api/uploadthing?actionType=upload&slug=publicMedia",
        {
          headers: {
            ...owner.headers,
            "x-uploadthing-version": "7.7.4",
            "x-uploadthing-package": "uploadthing/client",
          },
          data: {
            input: { projectId, uploadId },
            files: [{ ...metadata, lastModified: Date.now() }],
          },
        },
      );
      expect(signed.status()).toBe(200);
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: metadata.type }), name);
      const transfer = await fetch((await signed.json())[0].url, {
        method: "PUT",
        headers: { Range: "bytes=0-", "x-uploadthing-version": "7.7.4" },
        body: form,
        signal: AbortSignal.timeout(60000),
      });
      expect(transfer.ok).toBeTruthy();
      await expect
        .poll(
          async () =>
            (await db.collection("mediaRecords").doc(uploadId).get()).get(
              "state",
            ),
          { timeout: 30000 },
        )
        .toBe("processing");
    } else {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.locator("#password").fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await page.getByRole("button", { name: "Continue free" }).click();
      await page.waitForURL("**/dashboard");
      await page.goto("/dashboard/editor");
      await page.getByLabel("Upload", { exact: true }).setInputFiles(video);
      await page.getByRole("radio", { name: /Allow public upload/ }).check();
      const reserved = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          /\/api\/projects\/[^/]+\/uploads$/.test(response.url()),
      );
      await page.getByRole("button", { name: "Upload publicly" }).click();
      const reservation = await reserved;
      expect(reservation.status()).toBe(201);
      uploadId = String((await reservation.json()).upload.id);
      uploadedProject = new URL(reservation.url()).pathname.split("/")[3];
      cleanup = "/api/projects/" + uploadedProject + "/uploads/" + uploadId;
      await expect(page.getByRole("status")).toContainText(
        "Uploaded publicly",
        {
          timeout: 80000,
        },
      );
    }
    expect(
      (await request.get(cleanup, { headers: stranger.headers })).status(),
    ).toBe(404);
    const record = await db.collection("mediaRecords").doc(uploadId).get();
    const key = record.get("key");
    if (typeof key !== "string")
      throw new Error("Callback did not register a file.");
    providerKey = key;
    const urls = await new UTApi({
      token: env.UPLOADTHING_TOKEN,
      logLevel: "Error",
    }).getFileUrls(key);
    rawUrl = urls.data[0]?.url;
    if (!rawUrl) throw new Error("Provider did not return a file URL.");
    const raw = await fetch(rawUrl, {
      method: "HEAD",
      signal: AbortSignal.timeout(15000),
    });
    expect(raw.ok).toBeTruthy();
    const maintenance = await fetch(
      "http://127.0.0.1:3124/api/media-maintenance",
      {
        method: "POST",
        headers: { Authorization: "Bearer " + env.MEDIA_MAINTENANCE_SECRET },
        signal: AbortSignal.timeout(60000),
      },
    );
    expect(maintenance.ok).toBeTruthy();
    if (speech)
      await editorWorkflow(
        request,
        owner.headers,
        stranger.headers,
        uploadedProject,
        uploadId,
        env.MEDIA_MAINTENANCE_SECRET,
        db,
        directory,
      );
    const asset = "/api/projects/" + uploadedProject + "/assets/" + uploadId;
    const playback = await request.get(asset + "/playback", {
      headers: owner.headers,
    });
    expect(playback.status()).toBe(200);
    const signedUrl = String((await playback.json()).url);
    expect(
      (
        await fetch(signedUrl, {
          method: "HEAD",
          signal: AbortSignal.timeout(15000),
        })
      ).ok,
    ).toBeTruthy();
    expect(
      (
        await request.get(asset + "/playback", { headers: stranger.headers })
      ).status(),
    ).toBe(404);
    expect(
      (await request.delete(cleanup, { headers: stranger.headers })).status(),
    ).toBe(404);
  } finally {
    try {
      if (cleanup) {
        const deletion = await request.delete(cleanup, {
          headers: owner.headers,
        });
        if (deletion.status() !== 202 || !(await deletion.json()).deleted)
          throw new Error(
            "Synthetic cloud cleanup failed; inspect the test upload in UploadThing.",
          );
        if (providerKey) {
          const api = new UTApi({
            token: env.UPLOADTHING_TOKEN,
            logLevel: "Error",
          });
          let found = false;
          for (let offset = 0; offset < 2000; offset += 100) {
            const listing = await api.listFiles({ limit: 100, offset });
            found ||= listing.files.some((item) => item.key === providerKey);
            if (listing.files.length < 100) break;
          }
          if (found)
            throw new Error("Deleted file remains in provider listing.");
        }
        if (rawUrl) {
          const freshUrl = new URL(rawUrl);
          freshUrl.searchParams.set("twinkle_test", randomUUID());
          const [cached, fresh] = await Promise.all(
            [rawUrl, freshUrl.href].map((url) =>
              fetch(url, {
                method: "HEAD",
                signal: AbortSignal.timeout(15000),
              }),
            ),
          );
          console.log(
            "Public URL after deletion: original=" +
              cached.status +
              ", cache-busted=" +
              fresh.status,
          );
          if (fresh.ok && expectedHash) {
            const download = await fetch(freshUrl, {
              signal: AbortSignal.timeout(15000),
            });
            const bytes = Buffer.from(await download.arrayBuffer());
            const matches =
              createHash("sha256").update(bytes).digest("hex") === expectedHash;
            console.log(
              "Original video bytes accessible after deletion: " + matches,
            );
            if (matches) console.log("Immediate public revocation failed");
          }
          const started = Date.now();
          const original = rawUrl;
          await expect
            .poll(
              async () =>
                Promise.all(
                  [original, freshUrl.href].map(async (url) => {
                    const r = await fetch(url, {
                      signal: AbortSignal.timeout(10000),
                      cache: "no-store",
                    });
                    await r.body?.cancel();
                    return [403, 404, 410].includes(r.status);
                  }),
                ),
              { timeout: 90000, intervals: [1000, 3000, 5000, 10000] },
            )
            .toEqual([true, true]);
          console.log(
            "Verified both public URLs denied after " +
              Math.round((Date.now() - started) / 1000) +
              "s",
          );
        }
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});
