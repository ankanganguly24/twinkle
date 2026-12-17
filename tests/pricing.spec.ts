import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createTestAccount } from "./support/create-account";

const wallet = "/api/pricing/wallet";
const emulated = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "1" && !!process.env.FIRESTORE_EMULATOR_HOST;

function store() {
  const app = getApps().find((item) => item.name === "pricing-tests")
    ?? initializeApp({ projectId: "demo-twinkle" }, "pricing-tests");
  return getFirestore(app);
}

async function createUser(request: APIRequestContext) {
  const signup = await request.post(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle",
    { data: { email: `${randomUUID()}@example.test`, password: randomUUID(), returnSecureToken: true } },
  );
  expect(signup.ok()).toBeTruthy();
  const { localId, idToken } = await signup.json();
  return { uid: localId as string, headers: { Authorization: `Bearer ${idToken}` } };
}

test("public pricing shows the plans without linking to the studio wallet", async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { name: "Make your first short free." })).toBeVisible();
  for (const name of ["Free", "Creator", "Studio"])
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Have a coupon code?" })).toHaveCount(0);
  await expect(page.locator('a[href^="/dashboard"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  expect((await request.get(wallet)).status()).toBe(401);
  expect((await request.post(wallet, {
    headers: { Origin: "https://foreign.example" }, data: { code: "WELCOME50" },
  })).status()).toBe(403);
});

test("signed-in creator applies a coupon, sees both prices and saves one pack", async ({ page }) => {
  test.skip(!emulated, "Requires Firebase emulators");
  const campaign = store().collection("pricingCampaigns").doc("welcome50");
  const before = await campaign.get();
  await campaign.set({ claimed: 40 });
  try {
    await page.goto("/signup");
    await createTestAccount(page);
    await page.getByPlaceholder("First name or creator name").fill("Mira");
    for (const choice of ["Fitness", "Talking head", "English"]) {
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByRole("button", { name: new RegExp(choice) }).click();
    }
    await page.getByRole("button", { name: "Open studio" }).click();
    await page.getByRole("link", { name: "Plans and tokens" }).click();
    await expect(page).toHaveURL("/dashboard/plans");
    await expect(page.getByRole("navigation", { name: "Studio navigation" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
    await expect(page.getByText(/10 tokens available/)).toBeVisible();
    const remaining = page.getByRole("link", { name: "10 welcome coupons left" });
    await expect(remaining).toHaveClass(/text-warning/);
    const coupon = page.getByRole("button", { name: "Have a coupon code?" });
    await coupon.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("textbox", { name: "Coupon code" })).toBeFocused();
    await page.getByRole("textbox", { name: "Coupon code" }).fill("not-a-coupon");
    await page.getByRole("button", { name: "Apply coupon" }).click();
    await expect(page.getByRole("region", { name: "Your token wallet" }).getByRole("alert")).toHaveText("That coupon code is invalid.");
    await page.getByRole("textbox", { name: "Coupon code" }).fill(" welcome50 ");
    await page.getByRole("button", { name: "Apply coupon" }).click();
    await expect(page.getByText(/^60 tokens available/)).toBeVisible();
    await expect(page.getByRole("link", { name: "9 welcome coupons left" })).toBeVisible();
    await expect(page.getByText("₹149.50", { exact: true })).toBeVisible();
    await expect(page.getByText("₹349.50", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Save Creator preference" }).click();
    await expect(page.getByRole("status")).toContainText("No payment was taken.");
    await page.reload();
    await expect(page.getByRole("button", { name: "Preference saved" })).toBeDisabled();
    await expect(page.getByText(/^60 tokens available/)).toBeVisible();
    await page.screenshot({ path: "test-results/pricing-desktop.png", fullPage: true });
    await page.setViewportSize({ width: 375, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await page.screenshot({ path: "test-results/pricing-mobile.png", fullPage: true });
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: "Creator", exact: true })).toBeVisible();
    await expect(page.locator('a[href^="/dashboard"]')).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Your token wallet" })).toHaveCount(0);
  } finally {
    if (before.exists) await campaign.set({ claimed: before.get("claimed") });
    else await campaign.delete();
  }
});

test("the last coupon is atomic and replays cannot refill a wallet", async ({ request }) => {
  test.skip(!emulated, "Requires Firebase emulators");
  const campaign = store().collection("pricingCampaigns").doc("welcome50");
  const before = await campaign.get();
  await campaign.set({ claimed: 49 });
  try {
    const users = await Promise.all([createUser(request), createUser(request)]);
    const claim = ({ headers }: (typeof users)[number]) => request.post(wallet, { headers, data: { code: "WELCOME50" } });
    const results = await Promise.all(users.map(claim));
    expect(results.map((result) => result.status()).sort()).toEqual([200, 409]);
    const index = results.findIndex((result) => result.ok());
    const replay = await claim(users[index]);
    expect(await replay.json()).toMatchObject({ balance: 60, claimed: true });
    expect((await campaign.get()).get("claimed")).toBe(50);
    const { headers } = users[1 - index];
    expect(await (await request.get(wallet, { headers })).json()).toMatchObject({ balance: 10, claimed: false });
    expect((await request.post(wallet, { headers, data: { pack: "studio", balance: 1000 } })).status()).toBe(400);
    const walletDocument = `http://127.0.0.1:8080/v1/projects/demo-twinkle/databases/(default)/documents/pricingWallets/${users[index].uid}`;
    expect((await request.get(walletDocument, { headers })).status()).toBe(403);
    expect((await request.get(walletDocument, { headers: users[index].headers })).status()).toBe(403);
    expect((await request.post(wallet, { headers, data: "x" })).status()).toBe(415);
    expect((await request.post(wallet, { headers, data: { code: "x".repeat(1100) } })).status()).toBe(413);
  } finally {
    if (before.exists) await campaign.set({ claimed: before.get("claimed") });
    else await campaign.delete();
  }
});

test("720p stays free and concurrent 1080p jobs charge a revision once", async ({ request }) => {
  test.skip(!emulated, "Requires Firebase emulators");
  const { headers, uid } = await createUser(request);
  const other = await createUser(request);
  const project = await request.post("/api/projects", {
    headers: { ...headers, "Idempotency-Key": randomUUID() }, data: { title: "Test 1080p exports" },
  });
  expect(project.status()).toBe(201);
  const { id: projectId } = await project.json();
  const assetId = randomUUID();
  await store().collection("mediaRecords").doc(assetId).set({
    uid, projectId, size: 1024, type: "video/mp4", purpose: "source", name: "sample.mp4",
    createdAt: Date.now(), expiresAt: Date.now() + 3600000, durationMs: 5000,
    key: "emulator-fixture", state: "ready",
  });
  const base = `/api/projects/${projectId}`;
  async function edit(version: number, endMs: number) {
    const response = await request.put(base + "/edit", {
      headers: { ...headers, "If-Match": `"${version}"` },
      data: { clips: [{ id: "first", assetId, startMs: 0, endMs }] },
    });
    expect(response.status()).toBe(200);
    return (await response.json()).revisionId as string;
  }
  async function enqueue(revisionId: string, resolution: string, endpoint = "exports", authHeaders = headers) {
    return request.post(`${base}/${endpoint}`, {
      headers: { ...authHeaders, "Idempotency-Key": randomUUID() },
      data: { revisionId, resolution, format: "mp4" },
    });
  }
  async function balance() {
    return (await (await request.get(wallet, { headers })).json()).balance;
  }
  const first = await edit(0, 3000);
  expect((await enqueue(first, "1080p", "exports", other.headers)).status()).toBe(404);
  expect((await enqueue(first, "1080p", "previews")).status()).toBe(400);
  expect((await enqueue(first, "720p")).status()).toBe(202);
  expect(await balance()).toBe(10);
  const renders = await Promise.all([enqueue(first, "1080p"), enqueue(first, "1080p")]);
  expect(renders.map((response) => response.status())).toEqual([202, 202]);
  expect(await balance()).toBe(0);
  const second = await edit(1, 2000);
  expect((await enqueue(second, "1080p")).status()).toBe(402);
  expect((await enqueue(second, "720p")).status()).toBe(202);
  expect((await enqueue(first, "1080p")).status()).toBe(202);
  expect(await balance()).toBe(0);
});
