import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1",
  "Firebase emulators required",
);

test("saved projects enforce ownership, retries and version checks", async ({
  request,
}) => {
  async function signUp() {
    const response = await request.post(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-twinkle",
      {
        data: {
          email: randomUUID() + "@example.test",
          password: randomUUID(),
          returnSecureToken: true,
        },
      },
    );
    expect(response.ok()).toBeTruthy();
    const result = await response.json();
    return { Authorization: "Bearer " + result.idToken };
  }
  const owner = await signUp();
  const stranger = await signUp();
  const folder = await request.post("/api/project-folders", {
    headers: { ...owner, "Idempotency-Key": randomUUID() },
    data: { name: "Fitness" },
  });
  expect(folder.status()).toBe(201);
  const { id: folderId } = await folder.json();
  const headers = { ...owner, "Idempotency-Key": randomUUID() };
  const data = { title: "Squat tips", folderId };
  const created = await request.post("/api/projects", { headers, data });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const retry = await request.post("/api/projects", { headers, data });
  expect((await retry.json()).id).toBe(id);
  expect(
    (
      await request.post("/api/projects", {
        headers,
        data: { title: "Different" },
      })
    ).status(),
  ).toBe(409);
  expect(
    (await request.get("/api/projects/" + id, { headers: stranger })).status(),
  ).toBe(404);
  expect(
    (await request.get("/api/projects", { headers: stranger })).status(),
  ).toBe(200);
  expect(
    (
      await request.patch("/api/projects/" + id, {
        headers: { ...stranger, "If-Match": '"1"' },
        data: { title: "Stolen" },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.patch("/api/projects/" + id, {
        headers: { ...owner, "If-Match": '"1"' },
        data: { title: "Updated" },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.patch("/api/projects/" + id, {
        headers: { ...owner, "If-Match": '"1"' },
        data: { title: "Stale" },
      })
    ).status(),
  ).toBe(412);
  const duplicate = await request.post("/api/projects/" + id + "/duplicate", {
    headers: { ...owner, "Idempotency-Key": randomUUID() },
  });
  expect(duplicate.status()).toBe(201);
  expect(
    (
      await request.delete("/api/project-folders/" + folderId, {
        headers: owner,
      })
    ).status(),
  ).toBe(204);
  expect(
    (
      await (
        await request.get("/api/projects/" + id, { headers: owner })
      ).json()
    ).folderId,
  ).toBeNull();
  expect(
    (
      await request.delete("/api/projects/" + id, { headers: stranger })
    ).status(),
  ).toBe(204);
  expect(
    (await request.get("/api/projects/" + id, { headers: owner })).status(),
  ).toBe(200);
  expect(
    (await request.delete("/api/projects/" + id, { headers: owner })).status(),
  ).toBe(204);
});
