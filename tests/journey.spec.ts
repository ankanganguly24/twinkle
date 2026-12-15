import { test, expect } from "@playwright/test";
import { createTestAccount } from "./support/create-account";
test.use({
  launchOptions: {
    executablePath: process.env.CHROME_BIN,
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
  permissions: ["camera", "microphone"],
});
test("planned pricing to studio with local recording", async ({
  page,
}) => {
  test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.screenshot({ path: "test-results/home.png" });
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByText("Pricing")
    .click();
  await expect(
    page.getByRole("heading", { name: "Normal", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Creator", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Try a shot plan" }).first().click();
  await expect(page.getByText("Continue as guest")).toHaveCount(0);
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Ankan");
  for (const choice of ["Fitness", "Silent vlog", "Hinglish"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  await page.getByText("Open studio").click();
  await expect(page.getByRole("heading", { name: "Hey, Ankan." })).toBeVisible();
  await page.getByLabel("What can you film right now?").fill("Too loud to record");
  await page.getByRole("button", { name: "Get my Reel plan" }).click();
  await page.getByRole("button", { name: "Make this video" }).click();
  await expect(page).toHaveURL("/dashboard/editor");
  await page
    .getByLabel("Upload", { exact: true })
    .setInputFiles("public/squat-demo.mp4");
  await expect(page.getByRole("button", { name: "Clip 1" })).toBeVisible();
  const transfers: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/uploadthing|\/uploads(?:\?|$)/.test(request.url()))
      transfers.push(request.url());
  });
  await expect(page.getByRole("radio", { name: "Keep on this device" })).toBeChecked();
  await page.getByRole("radio", { name: /Allow public upload/ }).check();
  await expect(page.getByRole("button", { name: "Upload publicly" })).toBeVisible();
  await page.getByRole("radio", { name: "Keep on this device" }).check();
  await expect(page.getByRole("button", { name: "Upload publicly" })).toHaveCount(0);
  expect(transfers).toHaveLength(0);
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page
    .getByRole("button", { name: "Enable camera and microphone" })
    .click();
  const live = page.getByLabel("Live camera preview");
  await expect
    .poll(() =>
      live.evaluate((video) =>
        video instanceof HTMLVideoElement ? video.readyState : 0,
      ),
    )
    .toBeGreaterThan(1);
  await page.getByRole("button", { name: "Start recording" }).click();
  const startedAt = await live.evaluate((video) =>
    video instanceof HTMLVideoElement ? video.currentTime : 0,
  );
  await expect
    .poll(() =>
      live.evaluate((video) =>
        video instanceof HTMLVideoElement ? video.currentTime : 0,
      ),
    )
    .toBeGreaterThan(startedAt + 0.35);
  await page.getByRole("button", { name: "Stop and keep take" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clip 2" })).toBeVisible();
  await page.getByRole("button", { name: "Clip 1" }).click();
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((video) =>
          video instanceof HTMLVideoElement ? video.readyState : 0,
        ),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login");
});
test("mobile layout and links", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const url of [
    "/",
    "/pricing",
    "/use-case",
    "/login",
    "/signup",
    "/tools",
  ]) {
    await page.goto(url);
    await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
    if (url === "/") await page.screenshot({ path: "test-results/mobile.png" });
  }
});
test("login uses the optimized hero artwork", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  const image = page.getByRole("img", { name: "An alpine valley" });
  await expect(image).toHaveAttribute("src", /alps\.webp/);
  await expect
    .poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth))
    .toBe(720);
});
test("invalid quote requests are refused", async ({ request }) => {
  expect(
    (
      await request.post("/api/quote", {
        data: { plan: "Single", items: ["sound"], amount: 0 },
      })
    ).status(),
  ).toBe(400);
});
