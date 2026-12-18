import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1",
  "Local media test configuration required",
);

async function user(request: APIRequestContext) {
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const response = await request.post(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle",
    {
      data: {
        email,
        password,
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
    email, password,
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

test("browser can generate captions when a legacy editor head counter differs from its revision", async ({ page, request }) => {
  const owner = await user(request);
  const project = database().collection("accounts").doc(owner.uid)
    .collection("projects").doc(owner.projectId);
  const assetId = randomUUID();
  const expiresAt = Date.now() + 300_000;
  await database().collection("mediaRecords").doc(assetId).set({
    ...file, uid: owner.uid, projectId: owner.projectId, state: "ready",
    durationMs: 5000, createdAt: Date.now(), expiresAt, key: "editor-fixture",
  });
  await project.collection("transcripts").doc(assetId).set({
    assetId, expiresAt, language: "en",
    words: [
      { text: "Here", startMs: 100, endMs: 500 },
      { text: "is", startMs: 520, endMs: 700 },
      { text: "the", startMs: 720, endMs: 900 },
      { text: "caption", startMs: 920, endMs: 1450 },
      { text: "test.", startMs: 1470, endMs: 1900 },
    ],
  });
  await project.collection("editor").doc("head").set({ version: 7 });
  await database().collection("profiles").doc(owner.uid).set({
    name: "Mira", niche: "Fitness", format: "Talking head", language: "English",
  });

  const editResponse = await request.get("/api/projects/" + owner.projectId + "/edit", { headers: owner.headers });
  expect(editResponse.status()).toBe(200);
  expect(editResponse.headers().etag).toBe('"7"');
  expect(await editResponse.json()).toMatchObject({ version: 7, edit: { clips: [] } });

  await page.goto("/login");
  await page.getByLabel("Email").fill(owner.email);
  await page.locator("#password").fill(owner.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByRole("button", { name: "Continue free" }).click();
  await page.goto("/dashboard/editor?project=" + encodeURIComponent(owner.projectId) + "&tool=captions");
  await page.route("**/api/projects/" + owner.projectId + "/edit", async (route) => {
    if (route.request().method() === "PATCH") {
      await route.continue({ headers: { ...route.request().headers(), "if-match": '"0"' } });
      return;
    }
    await route.continue();
  });
  await page.route("**/api/projects/" + owner.projectId + "/captions/auto-" + assetId, async (route) => {
    if (route.request().method() === "PUT") {
      await route.continue({ headers: { ...route.request().headers(), "if-match": '"0"' } });
      return;
    }
    await route.continue();
  });
  let interruptedJobPolls = 0;
  await page.route("**/api/projects/" + owner.projectId + "/exports/*", async (route) => {
    if (route.request().method() === "GET" && interruptedJobPolls === 0) {
      interruptedJobPolls += 1;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: "Generate captions", exact: true }).click();
  await expect(page.getByText("Captions are ready.", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(interruptedJobPolls).toBe(1);

  const saved = await request.get("/api/projects/" + owner.projectId + "/edit", { headers: owner.headers });
  expect(saved.status()).toBe(200);
  expect(await saved.json()).toMatchObject({
    version: 9,
    edit: {
      clips: [{ assetId }],
      tracks: [{ id: "auto-" + assetId, cues: [{ text: "Here is the caption test." }] }],
    },
  });
});

test("first cut survives refresh, preserves revision boundaries, and restores caption timing", async ({ page, request }) => {
  const owner = await user(request);
  const other = await user(request);
  const project = database().collection("accounts").doc(owner.uid).collection("projects").doc(owner.projectId);
  const assetId = randomUUID();
  const expiresAt = Date.now() + 300_000;
  await database().collection("mediaRecords").doc(assetId).set({
    ...file, uid: owner.uid, projectId: owner.projectId, state: "ready",
    durationMs: 4500, createdAt: Date.now(), expiresAt, key: "first-cut-fixture",
  });
  await project.collection("transcripts").doc(assetId).set({
    assetId, expiresAt, language: "en",
    words: [
      { text: "Start", startMs: 0, endMs: 450 },
      { text: "slowly.", startMs: 500, endMs: 950 },
      { text: "Stay", startMs: 2800, endMs: 3100 },
      { text: "steady.", startMs: 3150, endMs: 3600 },
    ],
    silences: [{ startMs: 1000, endMs: 2750 }],
  });
  const base = "/api/projects/" + owner.projectId;
  const key = { ...owner.headers, "Idempotency-Key": randomUUID() };
  const payload = {
    operation: "auto_edit", assetId,
    autoEdit: { templateId: "fast-fitness-tip", templateVersion: 1, baseVersion: 0, allowAI: false },
  };
  const queued = await request.post(base + "/processing-jobs", { headers: key, data: payload });
  expect(queued.status()).toBe(202);
  const { jobId } = await queued.json();
  expect((await (await request.post(base + "/processing-jobs", { headers: key, data: payload })).json()).jobId).toBe(jobId);
  const detail = base + "/exports/" + jobId;
  expect((await request.get(detail, { headers: other.headers })).status()).toBe(404);
  await expect.poll(async () => (await (await request.get(detail, { headers: owner.headers })).json()).state).toBe("succeeded");
  const proposal = (await (await request.get(detail, { headers: owner.headers })).json()).result;
  expect(proposal.edit.firstCut.cuts).toMatchObject([{ kind: "pause", active: false }]);
  expect(proposal.edit.tracks[0].cues[1].startMs).toBeLessThan(2800);
  expect((await (await request.get(base + "/edit", { headers: owner.headers })).json()).version).toBe(0);

  async function change(version: number, data: unknown, responseStatus = 200) {
    const response = await request.patch(base + "/edit", { headers: { ...owner.headers, "If-Match": `"${version}"` }, data });
    expect(response.status()).toBe(responseStatus);
    return response.json();
  }
  await database().collection("profiles").doc(owner.uid).set({
    name: "Alex", niche: "Fitness", format: "Talking head", language: "English",
  });
  await page.goto("/login");
  await page.getByLabel("Email").fill(owner.email);
  await page.locator("#password").fill(owner.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByRole("button", { name: "Continue free" }).click();
  await expect(page.getByRole("heading", { name: "Hey, Alex." })).toBeVisible();
  await page.goto("/dashboard/editor?project=" + encodeURIComponent(owner.projectId));
  await page.getByRole("tab", { name: "AI Tools", exact: true }).click();
  const applied = await change(0, { action: "applyFirstCut", jobId });
  expect(applied.version).toBe(1);
  await change(0, { action: "setZoom", enabled: true }, 412);
  await change(1, { action: "applyFirstCut", jobId }, 412);
  const cutId = proposal.edit.firstCut.cuts[0].id;
  const restored = await change(1, { action: "setCut", cutId, active: true });
  expect(restored.edit.clips).toMatchObject([{ startMs: 0, endMs: 4500 }]);
  expect(restored.edit.tracks[0].cues[1].startMs).toBe(2800);
  const disabled = await change(2, { action: "setCut", cutId, active: false });
  expect(disabled.edit.tracks[0].cues[1].startMs).toBe(proposal.edit.tracks[0].cues[1].startMs);
  const zoomed = await change(3, { action: "setZoom", enabled: true });
  expect(zoomed.edit.elements[0].enabled).toBe(true);
  const undo = await request.post(base + "/revisions/" + applied.revisionId + "/restore", {
    headers: { ...owner.headers, "If-Match": '"4"' },
  });
  expect(undo.status()).toBe(200);
  expect((await undo.json()).edit.elements[0].enabled).toBe(false);
  await page.route("**/playback", route => route.fulfill({ json: {
    url: new URL("/squat-demo.mp4", page.url()).href, expiresAt, mediaExpiresAt: expiresAt,
  } }));
  await page.reload();
  await expect(page.getByRole("region", { name: "Video preview" }).getByLabel("Edited video preview")).toBeVisible();
  await expect(page.locator("video")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Play edited preview" })).toHaveText("");
  await expect(page.getByRole("tab", { name: "Script" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "B-rolls" })).toHaveCount(0);
  await page.getByRole("tab", { name: "AI Tools", exact: true }).click();
  await page.getByRole("button", { name: "Apply auto zooms" }).click();
  await expect(page.getByRole("button", { name: "Remove auto zooms" })).toBeVisible();
  await page.getByRole("button", { name: "Suggest title" }).click();
  await expect(page.getByLabel("Opening title", { exact: true })).toHaveValue("Start slowly.");
  await page.getByRole("tab", { name: "Style", exact: true }).click();
  await page.getByRole("button", { name: /Spotlight Center/ }).click();
  await expect.poll(async () => (await (await request.get(base + "/edit", { headers: owner.headers })).json()).edit.tracks[0].style)
    .toMatchObject({ preset: "spotlight", position: "center", mode: "highlight" });
  await page.getByRole("button", { name: /Karaoke/ }).click();
  await expect.poll(async () => (await (await request.get(base + "/edit", { headers: owner.headers })).json()).edit.tracks[0].style.preset).toBe("karaoke");
  await page.getByRole("tab", { name: "Captions", exact: true }).click();
  const motionSave = page.waitForResponse(response =>
    response.url().endsWith(base + "/edit") && response.request().method() === "PATCH");
  await page.getByRole("button", { name: "Highlight each word" }).click();
  const savedMotion = await motionSave;
  expect(savedMotion.status()).toBe(200);
  const styled = await savedMotion.json();
  await expect(page.getByRole("button", { name: "Highlight each word" })).toHaveAttribute("aria-pressed", "true");
  expect(styled.edit.elements).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: "zoom", enabled: true }),
    expect.objectContaining({ id: "opening-hook", text: "Start slowly." }),
  ]));
  expect(styled.edit.tracks[0].style.mode).toBe("highlight");
  await database().collection("mediaRecords").doc(assetId).update({ expiresAt: Date.now() - 1 });
  await change(styled.version, { action: "setCut", cutId, active: true }, 410);
});

test("transcript filler cuts save a new editable revision and can be undone", async ({ page, request }) => {
  const owner = await user(request);
  const other = await user(request);
  const base = `/api/projects/${owner.projectId}`;
  const assetId = randomUUID();
  const expiresAt = Date.now() + 300_000;
  const db = database();
  await db.collection("mediaRecords").doc(assetId).set({
    ...file, uid: owner.uid, projectId: owner.projectId, state: "ready",
    durationMs: 3000, createdAt: Date.now(), expiresAt, key: "filler-fixture",
  });
  const revisions = await request.put(base + "/edit", {
    headers: { ...owner.headers, "If-Match": '"0"' },
    data: {
      clips: [{ id: "source", assetId, startMs: 0, endMs: 3000 }],
      tracks: [{ id: "filler-captions", language: "en", cues: [{
        id: "filler-cue", startMs: 60, endMs: 1700, text: "Keep umm your heels planted.",
        words: [
          { text: "Keep", startMs: 60, endMs: 350 },
          { text: "umm", startMs: 450, endMs: 750 },
          { text: "your heels planted.", startMs: 900, endMs: 1700 },
        ],
      }] }],
    },
  });
  expect(revisions.status()).toBe(200);
  const original = await revisions.json();
  const apply = (identity = owner, version = 1) => request.patch(base + "/edit", {
    headers: { ...identity.headers, "If-Match": `"${version}"` },
    data: { action: "removeFillers" },
  });
  expect((await apply(other)).status()).toBe(404);
  expect((await apply()).status()).toBe(409);
  await db.collection("accounts").doc(owner.uid).collection("projects").doc(owner.projectId)
    .collection("transcripts").doc(assetId).set({
      assetId, expiresAt, language: "en", speechAnalysisVersion: 1,
      speech: [{ startMs: 30, endMs: 370 }, { startMs: 450, endMs: 750 }, { startMs: 1310, endMs: 1900 }],
      fillers: [{ text: "umm", startMs: 450, endMs: 750, confidence: 0.81 }],
      words: [
        { text: "Keep", startMs: 60, endMs: 350 },
        { text: "your heels planted.", startMs: 1350, endMs: 1700 },
      ],
    });
  await db.collection("profiles").doc(owner.uid).set({ name: "Mira", niche: "Fitness", format: "Talking head", language: "English" });
  await page.goto("/login");
  await page.getByLabel("Email").fill(owner.email);
  await page.locator("#password").fill(owner.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByRole("button", { name: "Continue free" }).click();
  await expect(page).toHaveURL("/dashboard");
  await page.goto(`/dashboard/editor?project=${owner.projectId}`);
  await page.getByRole("tab", { name: "AI Tools", exact: true }).click();
  const saved = page.waitForResponse(response =>
    response.url().endsWith(base + "/edit") && response.request().method() === "PATCH");
  const filler = page.getByRole("switch", { name: "Remove filler words" });
  await filler.click();
  const clean = await saved;
  expect(clean.status()).toBe(200);
  const cleaned = (await clean.json()).edit;
  expect(cleaned.tracks[0].cues[0].text).toBe("Keep your heels planted.");
  expect(cleaned.clips.map(({ startMs, endMs }: { startMs: number; endMs: number }) => [startMs, endMs]))
    .toEqual([[0, 450], [750, 3000]]);
  expect((await apply()).status()).toBe(412);
  expect((await apply(owner, 2)).status()).toBe(409);
  await expect(filler).toBeChecked();
  const patch = () => page.waitForResponse(response => response.url().endsWith(base + "/edit") && response.request().method() === "PATCH");
  const pause = page.getByRole("switch", { name: "Trim long pauses" });
  const pauseSave = patch();
  await pause.click();
  expect((await (await pauseSave).json()).edit.speechTiming).toMatchObject({ fillers: 1, pauses: 1 });
  await expect(pause).toBeChecked();
  const restore = patch();
  await filler.click();
  const undo = await restore;
  await expect(filler).not.toBeChecked();
  expect(undo.status()).toBe(200);
  const paused = (await undo.json()).edit;
  expect(paused.speechTiming).toMatchObject({ fillers: 0, pauses: 1 });
  expect(paused.clips[0]).toMatchObject({ startMs: 0, endMs: 850 });
  const restorePauses = patch();
  await pause.click();
  const restored = (await (await restorePauses).json()).edit;
  await expect(pause).not.toBeChecked();
  expect(restored.clips).toEqual(original.edit.clips);
  expect(restored.tracks).toEqual(original.edit.tracks);
});
