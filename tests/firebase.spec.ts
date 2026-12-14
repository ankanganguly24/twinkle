import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1",
  "Local Firebase suite only",
);
test("signup, saved profile, login and recovery", async ({ page }) => {
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Password/).fill(password);
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.getByPlaceholder("First name or creator name").fill("Mira");
  for (const choice of ["Travel", "Talking head"]) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: choice }).click();
  }
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByText("Open studio").click();
  await expect(page.getByText("Hi, Mira")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Hi, Mira")).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("Hi, Mira")).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/login");
  await page.getByText("Forgot your password?").click();
  await page.getByLabel("Email").fill(email);
  await page.getByText("Send reset link").click();
  await expect(page.getByRole("status")).toContainText("Check your inbox");
});
test("profiles reject non-owners and unknown fields", async ({ request }) => {
  async function create() {
    const res = await request.post(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle",
      {
        data: {
          email: randomUUID() + "@example.test",
          password: randomUUID(),
          returnSecureToken: true,
        },
      },
    );
    expect(res.ok()).toBeTruthy();
    return await res.json();
  }
  const owner = await create(),
    stranger = await create();
  const url =
    "http://127.0.0.1:8080/v1/projects/demo-twinkle/databases/(default)/documents/profiles/" +
    owner.localId;
  const headers = { Authorization: "Bearer " + owner.idToken };
  const fields = {
    name: { stringValue: "Sam" },
    niche: { stringValue: "Fitness" },
    format: { stringValue: "Silent vlog" },
    language: { stringValue: "English" },
  };
  expect(
    (await request.patch(url, { headers, data: { fields } })).status(),
  ).toBe(200);
  expect((await request.get(url, { headers })).status()).toBe(200);
  expect(
    (
      await request.patch(url, {
        headers,
        data: { fields: { ...fields, admin: { booleanValue: true } } },
      })
    ).status(),
  ).toBe(403);
  for (const h of [
    {},
    { Authorization: "Bearer " + stranger.idToken },
  ] as Record<string, string>[]) {
    expect((await request.get(url, { headers: h })).status()).toBe(403);
    expect(
      (await request.patch(url, { headers: h, data: { fields } })).status(),
    ).toBe(403);
  }
});
