import { expect, test } from "@playwright/test";
import { createTestAccount } from "./support/create-account";

test("ideas routes require authentication and reject cross-origin writes", async ({ request }) => {
  const search = await request.get("/api/ideas/search");
  expect(search.status()).toBe(401);
  expect(search.headers()["cache-control"]).toBe("no-store");
  for (const route of ["film-now", "feedback"]) {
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
  await page.getByRole("link", { name: "Ideas & inspirations" }).click();
  await expect(page.getByText("Use a public Short or Reel as inspiration")).toHaveCount(0);
  const brief = "A first gym visit for someone with gym anxiety";
  if (process.env.YOUTUBE_API_KEY === "" && process.env.OPENROUTER_API_KEY === "") {
    const search = await page.request.get(`/api/ideas/search?q=${encodeURIComponent(brief)}`, { headers });
    expect(search.status()).toBe(200);
    expect(await search.json()).toMatchObject({ youtube: [], youtubeAvailable: false, ideas: [
      { title: expect.stringContaining(brief) }, { title: expect.stringContaining(brief) }, { title: expect.stringContaining(brief) },
    ] });
  }
  const field = page.getByRole("textbox", { name: "What do you want inspiration for?" });
  const originalIdeas = page.getByRole("region", { name: "Original ideas" });
  await page.route("**/api/ideas/search?*", route => route.fulfill({ json: { youtube: [], youtubeAvailable: true, ranking: "youtube" } }), { times: 1 });
  await field.fill(brief);
  await page.getByRole("button", { name: "Research videos" }).click();
  await expect(originalIdeas.getByRole("article")).toHaveCount(3);
  await page.route("**/api/ideas/search?*", route => route.fulfill({ status: 503, json: { error: "Unavailable" } }), { times: 1 });
  await field.fill("A quiet stretch routine at my desk");
  await page.getByRole("button", { name: "Research videos" }).click();
  await expect(originalIdeas.getByRole("heading", { name: /A quiet stretch routine at my desk/ })).toHaveCount(3);
  await originalIdeas.getByRole("button", { name: "Make this video" }).first().click();
  await expect(page).toHaveURL("/dashboard/editor?brief=1");
  expect((await page.request.post("/api/ideas/inspiration", { headers, data: {} })).status()).toBe(404);
});

test("creator memory persists reactions, rejects foreign daily ideas, and clears only the caller’s history", async ({ browser }) => {
  test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");
  async function onboard() {
    const page = await browser.newPage({ baseURL: "http://127.0.0.1:3123" });
    await page.goto("http://127.0.0.1:3123/signup");
    await createTestAccount(page);
    await page.getByPlaceholder("First name or creator name").fill("Mira");
    for (const option of ["Fitness", "Talking head", "English"]) {
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByRole("button", { name: option, exact: false }).click();
    }
    const accountRequest = page.waitForRequest(request => request.url().endsWith("/api/auth/me"));
    await page.getByRole("button", { name: "Open studio" }).click();
    const { authorization: Authorization } = await (await accountRequest).allHeaders();
    await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
    return { page, headers: { Authorization } };
  }

  const owner = await onboard();
  const other = await onboard();
  const path = "/api/ideas/feedback";
  try {
    await owner.page.getByRole("button", { name: "Get today’s idea" }).click();
    const next = owner.page.locator("time");
    await expect(next).toBeVisible();
    const id = await next.getAttribute("datetime");
    await owner.page.getByRole("button", { name: "Hook", exact: true }).click();
    await owner.page.getByRole("button", { name: "Love this" }).click();
    await expect(owner.page.getByRole("button", { name: "Love this" })).toHaveAttribute("aria-pressed", "true");
    await owner.page.reload();
    await expect(owner.page.getByRole("button", { name: "Love this" })).toHaveAttribute("aria-pressed", "true");

    const otherRead = await other.page.request.get(path, { headers: other.headers });
    expect(await otherRead.json()).toEqual({ items: [] });
    expect((await other.page.request.post(path, {
      headers: other.headers, data: { kind: "daily", id, reaction: "skip" },
    })).status()).toBe(404);
    expect((await other.page.request.delete(path, { headers: other.headers })).status()).toBe(204);

    await owner.page.getByRole("button", { name: "Skip this" }).click();
    await expect(owner.page.getByRole("button", { name: "Skip this" })).toHaveAttribute("aria-pressed", "true");
    expect(await (await owner.page.request.get(path, { headers: owner.headers })).json())
      .toMatchObject({ items: [{ id, reaction: "skip", reason: "Hook" }] });
    await owner.page.getByRole("link", { name: "Open profile" }).click();
    await owner.page.getByRole("button", { name: "Clear creator memory", exact: true }).click();
    await owner.page.getByRole("button", { name: "Confirm clear creator memory" }).click();
    await expect(owner.page.getByText("No feedback saved yet.")).toBeVisible();
  } finally {
    await owner.page.close();
    await other.page.close();
  }
});
