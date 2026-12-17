import { expect, test } from "@playwright/test";

const widths = [375, 430, 768, 1024, 1280, 1440, 1920];

test("landing page stays within each requested breakpoint", async ({
  page,
}) => {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Make your first",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    if (width === 375) {
      await page.getByRole("button", { name: "Open menu" }).press("Enter");
      await expect(
        page.getByRole("dialog").getByRole("link", { name: "Pricing" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "Open menu" }),
      ).toBeFocused();
    }
    if (width === 375 || width === 1440) {
      await page.locator("main img[loading=lazy]").evaluateAll((images) => {
        for (const image of images) image.setAttribute("loading", "eager");
      });
      await page
        .locator("main img:visible")
        .evaluateAll((images) =>
          Promise.all(
            images.map((image) =>
              image instanceof HTMLImageElement ? image.decode() : undefined,
            ),
          ),
        );
      await page.screenshot({
        path: `test-results/landing-${width}.jpg`,
        fullPage: true,
        animations: "disabled",
      });
      await page.screenshot({
        path: `test-results/landing-hero-${width}.jpg`,
        animations: "disabled",
      });
    }
    if (width === 1440) {
      const freeOffer = page.getByRole("heading", {
        name: "Make your first short free.",
      });
      const bounds = await freeOffer.boundingBox();
      expect(bounds).not.toBeNull();
      if (!bounds) throw new Error("Free offer heading is not visible.");
      expect(Math.abs((bounds.x + bounds.width / 2) - width / 2)).toBeLessThan(2);
    }
  }
});

test("the sticky preview follows each workflow stage in both directions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 720 });
  await page.goto("/");
  const workflow = page.getByRole("region", {
    name: "From fitness idea to finished Reel.",
  });
  const steps = workflow.getByRole("listitem");
  for (const [index, stage] of [
    [0, "choose an idea"],
    [1, "record or upload"],
    [2, "review and export"],
    [1, "record or upload"],
  ] as const) {
    await steps
      .nth(index)
      .evaluate((step) =>
        step.scrollIntoView({ block: "center", behavior: "instant" }),
      );
    await expect(
      workflow.getByRole("group", { name: `Example ${stage} screen` }),
    ).toBeInViewport();
    await expect(steps.nth(index)).toHaveAttribute("aria-current", "step");
  }
});

test("the fitness demo, sample edit and planned packaging work", async ({
  page,
}) => {
  await page.goto("/");
  const video = page.locator("video");
  await page.getByRole("button", { name: "Play comparison" }).click();
  await expect
    .poll(() =>
      video.evaluate((element) =>
        element instanceof HTMLVideoElement ? element.currentTime : 0,
      ),
    )
    .toBeGreaterThan(0);
  await expect(video).toHaveJSProperty("muted", false);
  const editedDuration = await video.evaluate((element) =>
    element instanceof HTMLVideoElement ? element.duration : 0,
  );
  await page.getByRole("button", { name: "Mute comparison" }).click();
  await expect(video).toHaveJSProperty("muted", true);
  await page.getByRole("button", { name: "Original", exact: true }).click();
  await expect(video).toHaveAttribute("src", "/squat-original.mp4");
  await page.getByRole("button", { name: "Play comparison" }).click();
  await expect
    .poll(() =>
      video.evaluate((element) =>
        element instanceof HTMLVideoElement ? element.duration : 0,
      ),
    )
    .toBeGreaterThan(editedDuration + 6);
  await page.getByRole("button", { name: "Pause comparison" }).click();
  await expect(video).toHaveJSProperty("paused", true);

  const prompt = page.getByRole("tab", { name: "I have a tip" });
  await prompt.focus();
  await prompt.press("ArrowDown");
  await expect(
    page.getByRole("tab", { name: "I have no idea" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText(
    "What I pack for a short gym session",
  );

  const photo = page.getByRole("img", {
    name: "Sample knee photo shown at the phrase",
  });
  await expect(photo).toBeVisible();
  await expect(page.getByText("0:06", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Shorten opening by 2s" }).click();
  await expect(photo).toBeVisible();
  await expect(page.getByText("0:04", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to camera" }).click();
  await expect(photo).toHaveCount(0);
  await expect(page.getByRole("slider")).toHaveCount(0);

  await page
    .getByRole("button", { name: "Can I record or bring in a video?" })
    .click();
  await expect(page.getByText(/choose existing clips/i)).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByText("Pricing").click();
  await expect(page).toHaveURL("/pricing");
  await expect(
    page.getByRole("heading", { name: "Free", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Creator", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
});

test("roadmap separates available features from planned work", async ({ page }) => {
  await page.goto("/roadmap");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "What Twinkle can do today",
  );
  await expect(page.getByRole("heading", { name: "Built and in the studio" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we are working toward" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Automatic B-roll and visual suggestions" })).toBeVisible();
});
