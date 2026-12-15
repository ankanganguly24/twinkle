import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1",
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
    getApps().find((item) => item.name === "editor-tests") ??
    initializeApp({ projectId: "demo-twinkle" }, "editor-tests");
  return getFirestore(app);
}

test("editor serializes competing writes, rejects other users’ sources and rolls back invalid batches", async ({
  request,
}) => {
  const owner = await user(request),
    other = await user(request);
  const base = "/api/projects/" + owner.projectId,
    url = base + "/edit",
    headers = owner.headers;
  const assetId = randomUUID(),
    foreign = randomUUID();
  for (const [id, account] of [
    [assetId, owner],
    [foreign, other],
  ] as const) {
    await database()
      .collection("mediaRecords")
      .doc(id)
      .set({
        ...file,
        uid: account.uid,
        projectId: account.projectId,
        createdAt: Date.now(),
        expiresAt: Date.now() + 3600000,
        durationMs: 5000,
        key: "emulator-fixture",
        state: "ready",
      });
  }
  expect((await request.get(url)).status()).toBe(401);
  expect((await request.get(url, { headers: other.headers })).status()).toBe(
    404,
  );
  const library = "/api/library/assets";
  const registration = {
    assetId,
    projectId: owner.projectId,
    rights: "owned",
    rightsConfirmed: true,
  };
  expect(
    (await request.post(library, { headers, data: registration })).status(),
  ).toBe(201);
  expect(
    (
      await request.delete(library + "/" + assetId, { headers: other.headers })
    ).status(),
  ).toBe(404);
  expect(
    (await request.delete(library + "/" + assetId, { headers })).status(),
  ).toBe(204);
  expect(
    (await request.delete(library + "/" + assetId, { headers })).status(),
  ).toBe(404);
  expect(
    (await database().collection("mediaRecords").doc(assetId).get()).get(
      "state",
    ),
  ).toBe("ready");
  const clip = { assetId, id: "first", startMs: 0, endMs: 3000 };
  const version = (n: number) => ({ ...headers, "If-Match": '"' + n + '"' });
  const put = (data: typeof clip) =>
    request.put(url, { headers: version(0), data: { clips: [data] } });
  expect((await put({ ...clip, assetId: foreign })).status()).toBe(404);
  expect((await put({ ...clip, endMs: 6000 })).status()).toBe(400);
  const writes = await Promise.all([put(clip), put(clip)]);
  expect(writes.map((r) => r.status()).sort()).toEqual([200, 412]);
  const first = await writes.find((r) => r.ok())?.json();
  const batch = await request.patch(url, {
    headers: version(1),
    data: {
      operations: [
        { op: "trim", id: "first", startMs: 50, endMs: 1500 },
        { op: "trim", id: "first", startMs: 50, endMs: 6000 },
      ],
    },
  });
  expect(batch.status()).toBe(400);
  expect(await (await request.get(url, { headers })).json()).toMatchObject({
    version: 1,
    edit: { clips: [clip] },
  });
  const parsed = await request.post(base + "/captions/imports", {
    headers,
    data: {
      language: "en",
      content:
        "1\n00:00:00,000 --> 00:00:01,000\nHello\n\n2\n00:00:00,500 --> 00:00:02,000\nOverlap\n\n3\n00:00:02,500 --> 00:00:04,000\nToo long",
    },
  });
  const { track, issues } = await parsed.json();
  expect(issues).toHaveLength(2);
  expect(
    (
      await request.put(base + "/captions/en", {
        headers: version(1),
        data: track,
      })
    ).status(),
  ).toBe(200);
  const restore = base + "/revisions/" + first.revisionId + "/restore";
  expect((await request.post(restore, { headers: version(2) })).status()).toBe(
    200,
  );
  expect((await request.post(restore, { headers: version(2) })).status()).toBe(
    412,
  );
  expect(await (await request.get(url, { headers })).json()).toMatchObject({
    version: 3,
    edit: { tracks: [] },
  });
  await database()
    .collection("mediaRecords")
    .doc(assetId)
    .update({ expiresAt: Date.now() - 100 });
  expect(
    (
      await request.put(url, { headers: version(3), data: { clips: [clip] } })
    ).status(),
  ).toBe(410);
});
