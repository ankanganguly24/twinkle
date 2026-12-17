import { expect, test } from "@playwright/test";
import { createTestAccount } from "./support/create-account";
test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");

test("Today preserves the daily idea through reload, profile changes and editing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/signup");
  await expect(page.getByText("Continue as guest")).toHaveCount(0);
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const choice of ["Fitness", "Talking head", "English"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  await page.getByRole("button", { name: "Open studio" }).click();
  const setup = page.getByRole("textbox", { name: "What can you film right now?" });
  await expect(setup).toBeVisible();
  await expect(page.getByRole("region", { name: "Check-ins" })).toContainText("1 day in your current streak");
  await page.getByRole("button", { name: "I already have clips." }).click();
  await expect(setup).toHaveValue("I already have clips.");
  await expect(setup).toBeVisible();
  await setup.fill("I’m sitting on a chair and have five minutes.");
  await page.getByRole("button", { name: "Get today’s idea" }).click();
  const idea = page.getByRole("region", {
    name: "One bodyweight squat cue to try",
  });
  await expect(idea).toBeVisible();
  const next = idea.locator("time");
  await expect(next).toBeVisible();
  const nextAt = await next.getAttribute("datetime");
  expect(Date.parse(nextAt!) - Date.now()).toBeGreaterThan(86_000_000);
  await expect(idea.getByRole("heading", { name: "Why this works" })).toBeVisible();
  await expect(idea.getByRole("heading", { name: "Sources & references" })).toBeVisible();
  await expect(idea.getByRole("link", { name: "ACE bodyweight squat guide" })).toBeVisible();
  await expect(idea.getByText("Opening hook", { exact: false })).toBeVisible();
  await expect(next).toHaveText(/Next idea in/);
  await expect(idea.getByText(/film it from your chair/i)).toBeVisible();
  await expect(idea.getByText("How to film it")).toHaveCount(0);
  await page.reload();
  await expect(idea).toBeVisible();
  await expect(next).toHaveAttribute("datetime", nextAt!);
  await expect(page.getByRole("button", { name: "Get today’s idea" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole("button", { name: "Make this video" }).click();
  await expect(page).toHaveURL("/dashboard/editor?brief=1");
  await page.getByText("View your script before recording").click();
  await expect(page.getByText(/For a bodyweight squat, I start/)).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles("public/squat-demo.mp4");
  await page.getByRole("button", { name: "Continue to editor" }).click();
  await expect(page.getByRole("tab", { name: "Script" })).toHaveCount(0);
  await page.getByRole("link", { name: "Open profile" }).click();
  await page
    .getByLabel("What can you talk about from experience?")
    .fill("Starting strength training");
  await page
    .getByLabel("Who are you making videos for?")
    .fill("New gym members");
  await page.getByLabel("Creator focus").selectOption("Fitness");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Profile updated." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Today", exact: true }).first().click();
  await expect(next).toHaveAttribute("datetime", nextAt!);
  await page.getByRole("link", { name: "Ideas", exact: true }).click();
  await page.getByLabel("What do you want inspiration for?").fill("squat");
  await page.getByRole("button", { name: "Research videos" }).click();
  const card = page
    .getByRole("article")
    .filter({ hasText: "Bodyweight Squat" });
  await expect(card).toContainText("Reviewed");
  await card.getByRole("link", { name: "Make my version" }).click();
  await expect(
    page.getByRole("heading", { name: "What to say" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Make this video" }).click();
  await page.locator('input[type="file"]').setInputFiles("public/squat-demo.mp4");
  await page.getByRole("button", { name: "Continue to editor" }).click();
  await expect(page.getByRole("tab", { name: "Script" })).toHaveCount(0);
  await page.getByRole("link", { name: "Today", exact: true }).first().click();
  await page.getByText("Only have a few seconds?", { exact: true }).click();
  await page.getByRole("textbox", { name: "Your filming setup" }).fill("am just sitting in the chair have 10 secs i cannot speak");
  await page.getByRole("button", { name: "Fit to my setup" }).click();
  await expect(page.getByText("10 seconds · One shot · No talking")).toBeVisible();
  await expect(page.getByText(/Stay in your chair/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Implementation Intentions: Strong Effects of Simple Plans" })).toBeVisible();
  await expect(page.locator("time[datetime=" + JSON.stringify(nextAt) + "]")).toBeVisible();
  await page.reload();
  await expect(page.getByText("10 seconds · One shot · No talking")).toBeVisible();

});

test("an unsupported recommendation leaves the daily slot open", async ({ page }) => {
  test.skip(Boolean(process.env.YOUTUBE_API_KEY), "Requires the offline research fixture");
  await page.goto("/signup");
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const choice of ["Travel", "Talking head", "English"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  await page.getByRole("button", { name: "Open studio" }).click();
  const request = page.waitForResponse(response =>
    response.url().endsWith("/api/ideas/film-now") && response.status() === 422);
  await page.getByRole("button", { name: "Get today’s idea" }).click();
  await request;
  await expect(page.getByText("We couldn’t verify a relevant source for today’s idea. Try again later.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Make this video" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Get today’s idea" })).toBeEnabled();
});

test("a new lifestyle creator gets a usable silent idea from the exact ten-second prompt", async ({ page }) => {
  await page.goto("/signup");
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const choice of ["Lifestyle", "Talking head", "English"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  await page.getByRole("button", { name: "Open studio" }).click();
  await page.getByRole("textbox", { name: "What can you film right now?" }).fill("am just sitting in the chair have 10 secs i cannot speak");
  await page.getByRole("button", { name: "Get today’s idea" }).click();
  await expect(page.getByText("10 seconds · One shot · No talking")).toBeVisible();
  await expect(page.getByText("When I stand up, I’ll write my first task.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Implementation Intentions: Strong Effects of Simple Plans" })).toBeVisible();
  await page.getByRole("button", { name: "Make this video" }).click();
  await expect(page).toHaveURL("/dashboard/editor?brief=1");
});
