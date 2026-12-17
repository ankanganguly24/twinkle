import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1" ||
    process.env.TWINKLE_TEST_MEDIA !== "1",
  "Local media test configuration required",
);

async function user(request: APIRequestContext) {
  const response = await request.post(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle",
    {
      data: {
        email: randomUUID() + "@example.test",
        password: randomUUID(),
        returnSecureToken: true,
      },
    },
  );
  expect(response.ok()).toBeTruthy();
  const { localId, idToken } = await response.json();
  const headers = { Authorization: "Bearer " + idToken };
  const project = await request.post("/api/projects", {
    headers: { ...headers, "Idempotency-Key": randomUUID() },
    data: { title: "Media test" },
  });
  expect(project.status()).toBe(201);
  return {
    uid: localId as string,
    headers,
    projectId: (await project.json()).id as string,
  };
}
const file = {
  size: 1024,
  type: "video/mp4",
  purpose: "source",
  name: "sample.mp4",
};
function database() {
  if (!process.env.FIRESTORE_EMULATOR_HOST)
    throw new Error("Firestore emulator required.");
  const app =
    getApps().find((item) => item.name === "media-tests") ??
    initializeApp({ projectId: "demo-twinkle" }, "media-tests");
  return getFirestore(app);
}

test("media routes enforce ownership, validation and quotas", async ({
  request,
}) => {
  const owner = await user(request);
  const stranger = await user(request);
  const base = "/api/projects/" + owner.projectId;
  const headers = { ...owner.headers, "Idempotency-Key": randomUUID() };
  expect((await request.get(base + "/assets")).status()).toBe(401);
  expect(
    (
      await request.post(base + "/uploads", {
        headers,
        data: { ...file, size: 0 },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(base + "/uploads", {
        headers: { ...stranger.headers, "Idempotency-Key": randomUUID() },
        data: file,
      })
    ).status(),
  ).toBe(404);
  const reserved = await request.post(base + "/uploads", {
    headers,
    data: file,
  });
  expect(reserved.status()).toBe(201);
  const { upload } = await reserved.json();
  const projectList = await request.get("/api/projects", {
    headers: owner.headers,
  });
  expect(projectList.ok()).toBeTruthy();
  expect(
    (await projectList.json()).projects.find(
      (project: { id: string }) => project.id === owner.projectId,
    ).mediaCount,
  ).toBe(1);
  expect(
    (
      await (
        await request.post(base + "/uploads", { headers, data: file })
      ).json()
    ).upload.id,
  ).toBe(upload.id);
  expect(
    (
      await request.post(base + "/uploads", {
        headers,
        data: { ...file, size: 2048 },
      })
    ).status(),
  ).toBe(409);
  expect(
    (await request.get(base + "/assets", { headers: owner.headers })).status(),
  ).toBe(200);
  expect(
    (
      await request.get(base + "/uploads/" + upload.id, {
        headers: stranger.headers,
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.post(base + "/uploads/" + upload.id + "/complete", {
        headers: owner.headers,
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.get(base + "/assets/" + upload.id + "/playback", {
        headers: owner.headers,
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.delete(base + "/assets/" + upload.id, {
        headers: stranger.headers,
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.delete("/api/projects/" + owner.projectId, {
        headers: owner.headers,
      })
    ).status(),
  ).toBe(409);
  expect(
    (await (await request.get("/api/usage", { headers: owner.headers })).json())
      .usedBytes,
  ).toBe(1024);
  expect(
    (
      await request.get("/api/capabilities", { headers: owner.headers })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.post("/api/processing/estimates", {
        headers: owner.headers,
        data: { size: 1024 },
      })
    ).status(),
  ).toBe(200);
  expect((await request.post("/api/media-maintenance")).status()).toBe(401);
  const db = database();
  await db
    .collection("mediaRecords")
    .doc(upload.id)
    .update({ expiresAt: Date.now() - 1 });
  expect(
    (
      await request.get(base + "/uploads/" + upload.id, {
        headers: owner.headers,
      })
    ).status(),
  ).toBe(410);
  expect(
    (
      await request.get(base + "/assets/" + upload.id + "/playback", {
        headers: owner.headers,
      })
    ).status(),
  ).toBe(410);
  await db
    .collection("mediaQuotas")
    .doc(owner.uid)
    .update({ bytes: 1024 * 1024 * 1024 });
  expect(
    (
      await request.post(base + "/uploads", {
        headers: { ...owner.headers, "Idempotency-Key": randomUUID() },
        data: file,
      })
    ).status(),
  ).toBe(429);
});

test("mobile grants are scoped and revocable", async ({ request }) => {
  const owner = await user(request);
  const stranger = await user(request);
  const base = "/api/projects/" + owner.projectId + "/mobile-upload-sessions";
  const created = await request.post(base, { headers: owner.headers });
  expect(created.status()).toBe(201);
  const session = await created.json();
  expect(
    (
      await request.get(base + "/" + session.id, { headers: stranger.headers })
    ).status(),
  ).toBe(404);
  const claim = "/api/mobile-upload-sessions/" + session.id + "/claim";
  const result = await request.post(claim, {
    data: { grant: session.grant, file },
  });
  expect(result.status()).toBe(201);
  expect(
    (
      await request.post(claim, {
        data: { grant: session.grant, file: { ...file, size: 2048 } },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.delete(base + "/" + session.id, { headers: owner.headers })
    ).status(),
  ).toBe(204);
  expect(
    (
      await request.post(claim, { data: { grant: session.grant, file } })
    ).status(),
  ).toBe(401);
});

test("public phone pairing requires consent on the phone and cannot authorize private upload", async ({ request }) => {
  const owner = await user(request);
  const sessions = `/api/projects/${owner.projectId}/mobile-upload-sessions`;
  const pairing = await request.post(sessions, { headers: owner.headers, data: { publicConsent: true } });
  expect(pairing.status()).toBe(201);
  const session = await pairing.json();
  expect(session.visibility).toBe("public");
  const path = `/api/mobile-upload-sessions/${session.id}/claim`;
  const claim = { grant: session.grant, file };
  expect((await request.post(path, { data: claim })).status()).toBe(409);
  const accepted = await request.post(path, { data: { ...claim, publicConsent: true } });
  expect(accepted.status()).toBe(201);
  const { endpoint, upload } = await accepted.json();
  expect(endpoint).toBe("publicMedia");
  const wrongMode = await request.post("/api/uploadthing?actionType=upload&slug=privateMedia", {
    headers: { "x-twinkle-upload-grant": session.grant, "x-uploadthing-version": "7.7.4", "x-uploadthing-package": "uploadthing/client" },
    data: { input: { projectId: owner.projectId, uploadId: upload.id }, files: [{ name: file.name, size: file.size, type: file.type, lastModified: Date.now() }] },
  });
  expect(wrongMode.ok()).toBe(false);
  expect((await request.delete(`${sessions}/${session.id}`, { headers: owner.headers })).status()).toBe(204);
  expect((await request.post(path, { data: { ...claim, publicConsent: true } })).status()).toBe(401);
});

test("owned jobs can be canceled and retried within attempt limits", async ({
  request,
}) => {
  const owner = await user(request);
  const stranger = await user(request);
  const base = "/api/projects/" + owner.projectId;
  const result = await request.post(base + "/uploads", {
    headers: { ...owner.headers, "Idempotency-Key": randomUUID() },
    data: file,
  });
  const { upload } = await result.json();
  const jobId = randomUUID();
  const db = database();
  await db
    .collection("mediaRecords")
    .doc(upload.id)
    .update({ state: "processing", jobId });
  await db.collection("mediaJobs").doc(jobId).set({
    uid: owner.uid,
    projectId: owner.projectId,
    assetId: upload.id,
    state: "queued",
    progress: 0,
    attempts: 0,
    operation: "probe",
  });
  const url = base + "/jobs/" + jobId;
  expect((await request.get(url, { headers: stranger.headers })).status()).toBe(
    404,
  );
  expect((await request.get(url, { headers: owner.headers })).status()).toBe(
    200,
  );
  expect(
    (await request.post(url + "/cancel", { headers: owner.headers })).status(),
  ).toBe(200);
  expect(
    (await request.post(url + "/retry", { headers: owner.headers })).status(),
  ).toBe(202);
  await db
    .collection("mediaJobs")
    .doc(jobId)
    .update({ state: "failed", attempts: 3 });
  expect(
    (await request.post(url + "/retry", { headers: owner.headers })).status(),
  ).toBe(409);
});

test("media read latency under concurrent requests", async ({ request }) => {
  test.skip(process.env.TWINKLE_BENCHMARK !== "1", "Opt-in local benchmark");
  const owner = await user(request);
  const path = "/api/projects/" + owner.projectId + "/assets";
  const timings: number[] = [];
  for (let batch = 0; batch < 10; batch++) {
    await Promise.all(
      Array.from({ length: 10 }, async () => {
        const start = performance.now();
        const response = await request.get(path, { headers: owner.headers });
        expect(response.status()).toBe(200);
        timings.push(performance.now() - start);
      }),
    );
  }
  timings.sort((a, b) => a - b);
  console.log(
    "Local emulator asset reads, 100 requests, concurrency 10: " +
      "p50=" +
      Math.round(timings[49]) +
      "ms p95=" +
      Math.round(timings[94]) +
      "ms",
  );
});

test("public reservations require consent and cannot reuse private reservations", async ({
  request,
}) => {
  test.skip(
    process.env.TWINKLE_TEST_PUBLIC_MEDIA !== "1",
    "Public storage test configuration required",
  );
  const owner = await user(request);
  const path = "/api/projects/" + owner.projectId + "/uploads";
  const headers = { ...owner.headers, "Idempotency-Key": randomUUID() };
  expect(
    (
      await request.post(path, {
        headers,
        data: { file, publicConsent: false },
      })
    ).status(),
  ).toBe(400);
  const publicResult = await request.post(path, {
    headers,
    data: { file, publicConsent: true },
  });
  expect(publicResult.status()).toBe(201);
  expect((await publicResult.json()).endpoint).toBe("publicMedia");
  expect((await request.post(path, { headers, data: file })).status()).toBe(
    409,
  );
});
