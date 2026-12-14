import { test, expect } from "@playwright/test";
test("pricing to guest studio", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.screenshot({ path: "test-results/home.png" });
  await page.getByRole("navigation").getByText("Pricing").click();
  await page.getByRole("switch", { name: "Smart cuts" }).click();
  await expect(page.getByText("₹29", { exact: true })).toHaveCount(2);
  await page.getByText("Choose Single").click();
  await page.getByText("Continue as guest").click();
  await page.getByPlaceholder("First name or creator name").fill("Ankan");
  for (const choice of ["Fitness", "Silent vlog", "Hinglish"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  await page.getByText("Open studio").click();
  await expect(page.getByText("Hi, Ankan")).toBeVisible();
  await expect(page.getByText(/10s/)).toBeVisible();
  await page.screenshot({ path: "test-results/studio.png" });
  await page.getByRole("tab", { name: "Plan" }).click();
  await expect(page.getByText(/Single · ₹29/)).toBeVisible();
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
test("invalid quote requests are refused", async ({ request }) => {
  expect(
    (
      await request.post("/api/quote", {
        data: { plan: "Single", items: ["sound"], amount: 0 },
      })
    ).status(),
  ).toBe(400);
});
