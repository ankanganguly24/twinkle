import { expect, test } from "@playwright/test";
import { createTestAccount } from "./support/create-account";

test("ideas routes require authentication and reject cross-origin writes", async ({ request }) => {
  const search = await request.get("/api/ideas/search");
  expect(search.status()).toBe(401);
  expect(search.headers()["cache-control"]).toBe("no-store");
  for (const route of ["film-now", "inspiration"]) {
    const path = `/api/ideas/${route}`;
    expect((await request.post(path, { data: {} })).status()).toBe(401);
    expect((await request.post(path, {
      headers: { Origin: "https://other.example.test" },
      data: {},
    })).status()).toBe(403);
  }
});

test("an onboarded creator can plan locally and invalid provider requests are rejected", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");
  await page.goto("/signup");
  await createTestAccount(page);
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const option of ["Fitness", "Talking head", "English"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(option) }).click();
  }
  const accountRequest = page.waitForRequest(request => request.url().endsWith("/api/auth/me"));
  await page.getByRole("button", { name: "Open studio" }).click();
  const token = (await (await accountRequest).allHeaders()).authorization;
  const headers = { Authorization: token };
  const plan = await page.request.post("/api/ideas/film-now", {
    headers,
    data: { setup: "I’m sitting and have two minutes. It’s too loud to record." },
  });
  expect(plan.status()).toBe(200);
  expect(await plan.json()).toMatchObject({
    poweredByAI: false,
    plan: { shots: [expect.stringMatching(/seated/), expect.stringMatching(/screen/)] },
  });
  expect((await page.request.get("/api/ideas/search?q=one&q=two", { headers })).status()).toBe(400);
  for (const data of [
    { sourceUrl: "https://www.instagram.com/reel/ABC_123/", consent: false },
    { sourceUrl: "https://external.example.test/shorts/abcdefghijk", consent: true },
  ]) {
    expect((await page.request.post("/api/ideas/inspiration", {
      headers,
      data: { ...data, creatorNotes: "Opens with a question and ends with a tip." },
    })).status()).toBe(400);
  }

  await page.getByRole("link", { name: "More ideas" }).click();
  await page.getByLabel("Public video link").fill("https://www.instagram.com/reel/ABC_123/");
  await page.getByLabel(/What do you want to borrow/).fill(
    "Open with a question, use quick cuts, and end with one tip.",
  );
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  const request = page.waitForResponse(response => response.url().endsWith("/api/ideas/inspiration"));
  await page.getByRole("button", { name: "Make an original idea" }).click();
  const response = await request;
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result).toMatchObject({
    sourceUrl: "https://www.instagram.com/reel/ABC_123/",
    platform: "instagram",
    poweredByAI: expect.any(Boolean),
    inspectedVideo: false,
  });
  if (!process.env.OPENROUTER_API_KEY)
    await expect(page.getByText(/Here’s a local draft you can edit/)).toBeVisible();
  await page.getByRole("button", { name: "Make this video" }).click();
  await expect(page).toHaveURL(/\/dashboard\/editor\?brief=1$/);
  await expect(page.getByRole("heading", { name: result.analysis.title, exact: true })).toBeVisible();

});
