import { expect, test } from "@playwright/test";

test("signed-out visitors cannot open any studio page with a forged guest session", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    sessionStorage.setItem("twinkle.guest", "yes");
    sessionStorage.setItem("twinkle.profile", JSON.stringify({
      name: "Guest", niche: "Fitness", format: "Talking head", language: "English",
    }));
  });
  for (const path of ["/dashboard", "/dashboard/editor", "/dashboard/projects", "/dashboard/ideas", "/dashboard/help", "/dashboard/profile", "/dashboard/plans", "/onboarding"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("navigation", { name: "Quick navigation" })).toHaveCount(0);
  }
});
