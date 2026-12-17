import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createTestAccount } from "./support/create-account";

test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");

test("a creator can reload a saved edit, add a newly ready clip and download as the owner", async ({ page, browser }) => {
  const outputDir = process.env.EDITOR_OUTPUT_DIR;
  test.skip(!outputDir || !process.env.MEDIA_MAINTENANCE_SECRET, "Requires local test output storage");
  if (!outputDir || !process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Requires isolated editor fixtures.");

  await page.goto("/signup");
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const choice of ["Fitness", "Talking head", "English"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  await page.getByRole("button", { name: "Open studio" }).click();
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
  await page.getByRole("link", { name: "Editor", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "What do you want to make?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Caption a video/ }).click();
  await expect(page.getByRole("button", { name: "Upload from phone" })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles("public/squat-demo.mp4");
  const created = page.waitForResponse(response =>
    response.url().endsWith("/api/projects") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Continue to editor" }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const { id: projectId } = await response.json();
  await expect(page).toHaveURL(new RegExp("project=" + projectId));
  await expect(page.getByRole("tab", { name: "Captions" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("video")).toBeVisible();
  await page.getByRole("tab", { name: "Style", exact: true }).click();
  await page.getByRole("button", { name: "Punchy" }).click();
  await expect(page.getByRole("button", { name: "Punchy" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Captions", exact: true }).click();
  await page.getByText("Try a style with sample text", { exact: true }).click();
  await page.getByLabel("Preview text").fill("One cue for squats");
  await expect(page.getByRole("region", { name: "Video preview" })).toContainText("One cue for squats");
  await page.getByRole("tab", { name: "AI Tools", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open Media", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "B-rolls", exact: true })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Script", exact: true })).toHaveCount(0);
  await page.getByLabel("Project name").fill("One cue for squats");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Project saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Upload from phone" })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Editor tools" })).toHaveCount(0);

  await page.goto("/dashboard/projects/drafts");
  const draft = page.getByRole("row").filter({ hasText: "One cue for squats" });
  await expect(draft.getByRole("button", { name: /Delete permanently/ })).toHaveCount(0);
  await draft.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page.getByText("Project archived.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Archived", exact: true }).click();
  const archived = page.getByRole("row").filter({ hasText: "One cue for squats" });
  await archived.getByRole("button", { name: /Delete permanently/ }).click();
  const confirmation = page.getByRole("dialog", { name: "Delete project permanently?" });
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(confirmation).toHaveCount(0);
  await archived.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByText("Project restored.", { exact: true })).toBeVisible();

  const authorization = (await response.request().allHeaders()).authorization;
  const identity = await page.request.get("/api/auth/me", { headers: { authorization } });
  expect(identity.ok()).toBeTruthy();
  const { user } = await identity.json();
  const app = getApps().find(item => item.name === "editor-browser-tests") ??
    initializeApp({ projectId: "demo-twinkle" }, "editor-browser-tests");
  const db = getFirestore(app);
  const assetId = randomUUID();
  const now = Date.now();
  const asset = db.collection("mediaRecords").doc(assetId);
  await asset.set({
    uid: user.uid, projectId, name: "Squat sample.mp4", size: 1024, type: "video/mp4",
    purpose: "source", createdAt: now, expiresAt: now + 600000, state: "processing",
  });
  await page.goto("/dashboard/projects/drafts");
  await page.getByRole("button", { name: "Edit project name: One cue for squats" }).click();
  const name = page.getByRole("row").getByRole("textbox", { name: "Project name" });
  await name.fill("Squat form tip");
  await name.press("Tab");
  await expect(page.getByText("Project renamed.", { exact: true })).toBeVisible();
  const project = page.getByRole("row").filter({ hasText: "Squat form tip" });
  await expect(project.getByText(/Reel brief saved/)).toBeVisible();
  await project.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page).toHaveURL(new RegExp("/dashboard/editor\\?project=" + projectId));
  await expect(page.getByText(/Checking your cloud video/)).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Editor tools" })).toHaveCount(0);
  await asset.update({ state: "ready", durationMs: 3000, key: "emulator-fixture" });
  await expect(page.getByLabel("Project name")).toHaveValue("Squat form tip", { timeout: 12_000 });
  await expect(page.getByRole("button", { name: "Add clip" })).toBeVisible();
  await page.getByRole("button", { name: "Add clip" }).click();
  await expect(page.getByRole("heading", { name: "Timeline · 1 clips" })).toBeVisible();

  const id = randomUUID();
  const file = join(outputDir, id);
  await mkdir(outputDir, { recursive: true });
  await copyFile("public/squat-demo.mp4", file);
  try {
    await db.collection("mediaJobs").doc(id).set({
      editor: true, uid: user.uid, projectId, expiresAt: now + 600000,
      state: "succeeded", file: id, revisionId: id,
      format: "mp4", mime: "video/mp4", extension: "mp4", progress: 100,
    });
    await db.collection("accounts").doc(user.uid).collection("projects").doc(projectId)
      .collection("exports").doc(id).set({ createdAt: now, revisionId: id, kind: "exports" });
    await page.reload();
    await expect(page.getByRole("heading", { name: "Timeline · 1 clips" })).toBeVisible();
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await expect(page.getByRole("link", { name: "View token balance" })).toHaveAttribute("href", "/dashboard/plans#coupon");
    const hdExport = page.waitForResponse(response =>
      response.url().endsWith("/exports") && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Export MP4 · 1080p" }).click();
    expect((await hdExport).status()).toBe(202);
    await expect(page.getByText("1080p export queued.", { exact: true })).toBeVisible();
    expect(await (await page.request.get("/api/pricing/wallet", { headers: { authorization } })).json())
      .toMatchObject({ balance: 0 });
    const transfer = page.waitForResponse(response => response.url().includes("&download="));
    const downloadEvent = page.waitForEvent("download", { timeout: 10_000 });
    await page.getByRole("button", { name: "Download", exact: true }).click();
    expect((await transfer).status()).toBe(200);
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe("twinkle.mp4");
    const path = await download.path();
    expect(await readFile(path)).toEqual(await readFile(file));

    const detail = await page.request.get("/api/projects/" + projectId + "/exports/" + id, { headers: { authorization } });
    expect(detail.ok()).toBeTruthy();
    const { downloadUrl } = await detail.json();
    const anonymous = await browser.newContext({ baseURL: new URL(page.url()).origin });
    try {
      expect((await anonymous.request.get(downloadUrl)).status()).toBe(401);
    } finally {
      await anonymous.close();
    }
  } finally {
    await rm(file, { force: true });
  }
});
