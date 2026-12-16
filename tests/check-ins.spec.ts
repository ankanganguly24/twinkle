import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("check-ins require authentication and reject foreign origins", async ({ request }) => {
  const path = "/api/account/check-ins";
  expect((await request.post(path, { data: { timeZone: "UTC" } })).status()).toBe(401);
  expect((await request.post(path, {
    headers: { Origin: "https://other.example.test" }, data: { timeZone: "UTC" },
  })).status()).toBe(403);
});

test("two devices share a check-in, and a different account gets its own", async ({ request }) => {
  test.skip(process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1", "Requires local Firebase emulators");
  async function account() {
    const result = await request.post("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle", {
      data: { email: `${randomUUID()}@example.test`, password: randomUUID(), returnSecureToken: true },
    });
    expect(result.ok()).toBeTruthy();
    return { Authorization: `Bearer ${(await result.json()).idToken}` };
  }
  const path = "/api/account/check-ins";
  const owner = await account();
  const other = await account();
  const concurrent = await Promise.all(Array.from({ length: 3 }, () =>
    request.post(path, { headers: owner, data: { timeZone: "Asia/Kolkata" } })
  ));
  const entries = await Promise.all(concurrent.map(async response => {
    expect(response.status()).toBe(200);
    return response.json();
  }));
  expect(entries[0]).toMatchObject({ currentStreak: 1, bestStreak: 1, timeZone: "Asia/Kolkata" });
  expect(entries.every(entry => entry.lastCheckIn === entries[0].lastCheckIn && entry.currentStreak === 1)).toBeTruthy();
  const secondDevice = await request.post(path, { headers: owner, data: { timeZone: "UTC" } });
  expect(await secondDevice.json()).toEqual(entries[0]);
  const otherAccount = await request.post(path, { headers: other, data: { timeZone: "UTC" } });
  expect(await otherAccount.json()).toMatchObject({ timeZone: "UTC", currentStreak: 1 });
});
