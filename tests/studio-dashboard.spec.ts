import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createTestAccount } from "./support/create-account";

test("studio navigation finds pages and Today opens an owned recent draft", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");
  await page.goto("/signup");
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const choice of ["Fitness", "Talking head", "English"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(choice) }).click();
  }
  const draftsRequest = page.waitForRequest(request => request.url().includes("/api/projects?"));
  await page.getByRole("button", { name: "Open studio" }).click();
  const headers = await (await draftsRequest).allHeaders();
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
  await expect(page.getByRole("region", { name: "Recent projects" })).toContainText("Your saved drafts will appear here.");
  const draft = await page.request.post("/api/projects", {
    headers: { Authorization: headers.authorization, "Idempotency-Key": randomUUID() },
    data: { title: "My next short" },
  });
  expect(draft.status()).toBe(201);
  const { id } = await draft.json();
  await page.reload();
  await expect(page.getByRole("region", { name: "Check-ins" })).toContainText("1 day in your current streak");
  await expect(page.getByRole("region", { name: "Recent projects" }).getByRole("link", { name: /My next short/ }))
    .toHaveAttribute("href", `/dashboard/editor?project=${id}`);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.getByRole("link", { name: "Twinkle", exact: true })).toHaveAttribute("href", "/dashboard");
  await expect(page.locator('a[href="/"], a[href="/pricing"]')).toHaveCount(0);
  await expect(page.locator("body")).toHaveCSS("background-image", "none");
  expect(await page.evaluate(() => [...document.querySelectorAll("body *")].some(element =>
    getComputedStyle(element).backgroundImage.includes("/alps.webp")))).toBe(false);
  const search = page.getByRole("textbox", { name: "Find a dashboard page" });
  await search.fill("archived");
  await expect(page.getByRole("navigation", { name: "Studio navigation" }).getByRole("link", { name: "Archived" })).toBeVisible();
  await search.fill("nothing matches");
  await expect(page.getByText("No matching pages.")).toBeVisible();
  await search.clear();
  await search.blur();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/studio-dashboard-desktop.png" });
  await page.setViewportSize({ width: 375, height: 820 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole("navigation", { name: "Quick navigation" })).toBeInViewport();
  await page.screenshot({ path: "test-results/studio-dashboard-mobile.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.getByRole("button", { name: "Open navigation" }).press("Enter");
  await expect(search).toBeVisible();
  await page.getByRole("button", { name: "Close navigation" }).click();
  await page.evaluate(() => { document.querySelector("#studio-nav")?.setAttribute("data-session-probe", "kept"); });
  const identityReads: string[] = [];
  page.on("request", request => { if (request.url().endsWith("/api/auth/me")) identityReads.push(request.url()); });
  await page.getByRole("region", { name: "Recent projects" }).getByRole("link", { name: /My next short/ }).click();
  await expect(page).toHaveURL(`/dashboard/editor?project=${id}`);
  await expect(page.locator("#studio-nav")).toHaveAttribute("data-session-probe", "kept");
  expect(identityReads).toHaveLength(0);
  await expect(page.getByText("Back to Today", { exact: true })).toHaveCount(0);
});
