import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { z } from "zod";
test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1",
  "Local Firebase suite only",
);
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
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Hey, Mira." })).toBeVisible();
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
  expect((await request.patch(url, { headers, data: { fields: withContext } })).status()).toBe(200);
  expect((await request.patch(url, { headers, data: { fields: { ...withContext, audience: { stringValue: "x".repeat(241) } } } })).status()).toBe(403);
  expect((await request.patch(url, { headers, data: { fields: { ...withContext, experience: { booleanValue: true } } } })).status()).toBe(403);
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
      await request.get("/api/auth/me", {
        headers: { Authorization: "Bearer invalid" },
      })
    ).status(),
  ).toBe(401);
  expect((await request.post("/api/auth/sign-out")).status()).toBe(204);
  expect((await request.get("/api/auth/me")).status()).toBe(401);
});
