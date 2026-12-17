import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { z } from "zod";
test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1",
  "Local Firebase suite only",
);
test("login errors appear in a dismissible toast", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(`${randomUUID()}@example.test`);
  await page.locator("#password").fill("incorrect-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  const toast = page.locator('[data-slot="toast"]');
  await expect(toast).toContainText("Email or password doesn’t match. Check both or reset your password.");
  await expect(page.getByRole("dialog", { name: "Want more 1080p exports?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(toast).toHaveCount(0);
});
test("signup, saved profile, login and recovery", async ({ page, request }) => {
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
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
  const upgrade = page.getByRole("dialog", { name: "Want more 1080p exports?" });
  await expect(upgrade).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
  await page.goto("/");
  await expect(page.locator('a[href^="/dashboard"]')).toHaveCount(0);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
  await page.getByRole("link", { name: "Open profile" }).click();
  await page
    .getByLabel("Who are you making videos for?")
    .fill("First-time travellers");
  const saving = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/auth/me") &&
      response.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Save changes" }).click();
  expect((await saving).status()).toBe(200);
  await expect(page.getByRole("status").filter({ hasText: "Profile updated" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Who are you making videos for?")).toHaveValue(
    "First-time travellers",
  );
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.locator("#password").fill(password);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Log in", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(upgrade).toBeInViewport();
  await expect(upgrade).toContainText("100 tokens");
  await expect(upgrade).toContainText("300 tokens");
  await expect(upgrade.getByRole("button", { name: "Continue free" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(upgrade).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
  await expect(upgrade).toHaveCount(0);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await upgrade.getByRole("link", { name: "View upgrade options" }).click();
  await expect(page).toHaveURL("/dashboard/plans");
  await expect(page.getByRole("heading", { name: "Plans and tokens" })).toBeVisible();
  await expect(upgrade).toHaveCount(0);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/login");
  await page.getByText("Forgot your password?").click();
  await page.getByLabel("Email").fill(email);
  await page.getByText("Send reset link").click();
  await expect(page.getByRole("status")).toContainText("Check your inbox");

  const codes = await request.get(
    "http://127.0.0.1:9099/emulator/v1/projects/demo-twinkle/oobCodes",
  );
  expect(codes.ok()).toBeTruthy();
  const { oobCodes } = z
    .object({
      oobCodes: z.array(z.object({ email: z.email(), oobCode: z.string() })),
    })
    .parse(await codes.json());
  const resetCode = oobCodes.find((code) => code.email === email);
  if (!resetCode)
    throw new Error("The recovery request did not generate a reset code");
  const newPassword = randomUUID();
  const reset = await request.post(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-twinkle",
    { data: { oobCode: resetCode.oobCode, newPassword } },
  );
  expect(reset.ok()).toBeTruthy();
  expect(
    (
      await request.post("/api/auth/sign-in", { data: { email, password } })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post("/api/auth/sign-in", {
        data: { email, password: newPassword },
      })
    ).status(),
  ).toBe(200);
});
test("API sign-in, owner-only profiles and sign-out", async ({ request }) => {
  async function create() {
    const email = randomUUID() + "@example.test";
    const password = randomUUID();
    const res = await request.post(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle",
      {
        data: {
          email,
          password,
          returnSecureToken: true,
        },
      },
    );
    expect(res.ok()).toBeTruthy();
    const { localId, idToken } = await res.json();
    return { localId, idToken, email, password };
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
  const withContext = {
    ...fields,
    experience: { stringValue: "Starting strength training" },
    audience: { stringValue: "New gym members" },
  };
  expect(
    (
      await request.patch(url, { headers, data: { fields: withContext } })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.patch(url, {
        headers,
        data: {
          fields: {
            ...withContext,
            audience: { stringValue: "x".repeat(241) },
          },
        },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.patch(url, {
        headers,
        data: {
          fields: { ...withContext, experience: { booleanValue: true } },
        },
      })
    ).status(),
  ).toBe(403);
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
  expect(
    (
      await request.post("/api/auth/sign-in", {
        data: { email: owner.email, password: "incorrect-password" },
      })
    ).status(),
  ).toBe(401);

  const login = await request.post("/api/auth/sign-in", {
    data: { email: owner.email, password: owner.password },
  });
  expect(login.status()).toBe(200);
  expect(await login.json()).toEqual({ ok: true });
  expect(login.headers()["set-cookie"]).toMatch(/HttpOnly; SameSite=strict/i);

  const me = await request.get(`/api/auth/me?uid=${stranger.localId}`);
  expect(me.status()).toBe(200);
  expect(await me.json()).toEqual({
    user: { uid: owner.localId, email: owner.email },
    profile: {
      name: "Sam",
      niche: "Fitness",
      format: "Silent vlog",
      language: "English",
      experience: "Starting strength training",
      audience: "New gym members",
    },
  });
  const otherMe = await request.get(`/api/auth/me?uid=${owner.localId}`, {
    headers: { Authorization: "Bearer " + stranger.idToken },
  });
  expect(otherMe.status()).toBe(200);
  expect(await otherMe.json()).toEqual({
    user: { uid: stranger.localId, email: stranger.email },
    profile: null,
  });
  expect(
    (
      await request.patch("/api/auth/me", {
        headers: { Authorization: "Bearer " + stranger.idToken },
        data: { audience: "Other readers" },
      })
    ).status(),
  ).toBe(404);
  for (const data of [
    {},
    { uid: stranger.localId, name: "Other" },
    { language: "Unknown" },
  ]) {
    expect((await request.patch("/api/auth/me", { data })).status()).toBe(400);
  }
  const updated = await request.patch(`/api/auth/me?uid=${stranger.localId}`, {
    data: { audience: "  Beginner lifters  " },
  });
  expect(updated.status()).toBe(200);
  expect(updated.headers()["cache-control"]).toBe("no-store");
  expect(await updated.json()).toEqual({
    user: { uid: owner.localId, email: owner.email },
    profile: {
      name: "Sam",
      niche: "Fitness",
      format: "Silent vlog",
      language: "English",
      experience: "Starting strength training",
      audience: "Beginner lifters",
    },
  });
  const concurrent = await Promise.all([
    request.patch("/api/auth/me", { headers, data: { name: "Sam Updated" } }),
    request.patch("/api/auth/me", { data: { audience: "" } }),
  ]);
  for (const response of concurrent) expect(response.status()).toBe(200);
  const persisted = await request.get("/api/auth/me");
  expect(await persisted.json()).toMatchObject({
    user: { uid: owner.localId },
    profile: {
      name: "Sam Updated",
      audience: "",
      experience: "Starting strength training",
    },
  });
  expect(
    (
      await request.get("/api/auth/me", {
        headers: { Authorization: "Bearer invalid" },
      })
    ).status(),
  ).toBe(401);
  expect((await request.post("/api/auth/sign-out")).status()).toBe(204);
  expect((await request.get("/api/auth/me")).status()).toBe(401);
});
