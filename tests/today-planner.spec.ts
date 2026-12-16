import { expect, test } from "@playwright/test";
import { createTestAccount } from "./support/create-account";
test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");

test("Today uses the profile and filming setup through adaptation and editing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/signup");
  await expect(page.getByText("Continue as guest")).toHaveCount(0);
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const choice of ["Travel", "Talking head", "English"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  await page.getByRole("button", { name: "Open studio" }).click();
  const setup = page.getByLabel("What can you film right now?");
  await expect(setup).toBeVisible();
  await setup.fill("I’m sitting on a chair and have five minutes.");
  await setup.press("Enter");
  const idea = page.getByRole("region", {
    name: "One thing I wish I’d packed for my last trip",
  });
  await expect(idea).toBeVisible();
  await expect(idea.getByText(/film it from your chair/i)).toBeVisible();
  await expect(idea.getByText("What to say")).toBeVisible();
  await idea.getByText("Why this idea?").click();
  await expect(idea.getByText(/No external source/)).toBeVisible();
  await idea.getByRole("button", { name: "Adapt this idea" }).click();
  await expect(idea.getByText(/close-up of a note or object/)).toBeVisible();
  await page.getByRole("button", { name: "Too loud to record" }).click();
  await expect(page.getByText("What to say or show")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByRole("button", { name: "I have two minutes" }).click();
  await expect(idea.getByText(/one short take/)).toBeVisible();
  await page.getByRole("button", { name: "Make this video" }).click();
  await expect(page).toHaveURL("/dashboard/editor?brief=1");
  await page.getByText("View your script before recording").click();
  await expect(page.getByText(/One thing I wish I’d packed for my last trip was/)).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles("public/squat-demo.mp4");
  await page.getByRole("button", { name: "Continue to editor" }).click();
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(page.getByLabel("What to say")).toHaveValue(
    /One thing I wish I’d packed/,
  );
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
  await expect(
    page.getByRole("heading", {
      name: /What to do when you walk into the gym/,
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "More ideas" }).click();
  await page.getByLabel("Keyword").fill("squat");
  await page.getByRole("button", { name: "Search references" }).click();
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
  await page.getByRole("tab", { name: "Script" }).click();
  await expect(page.getByLabel("What to say")).toHaveValue(/bodyweight squat/);
  await page.getByLabel("What to say").fill("My own edited script");
  await page.getByText("Why this idea?").click();
  await expect(page.getByRole("link", { name: /ACE Fitness/ })).toBeVisible();
  await expect(page.getByText(/New gym members/)).toBeVisible();
  await expect(page.getByLabel("What to say")).toHaveValue(
    "My own edited script",
  );
});
