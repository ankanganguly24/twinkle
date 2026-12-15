import { expect, test } from "@playwright/test";

test("auth endpoints reject invalid requests and allow repeated sign-out", async ({
  request,
}) => {
  const profile = await request.get("/api/auth/me");
  expect(profile.status()).toBe(401);
  expect(profile.headers()["cache-control"]).toBe("no-store");
  expect(
    (await request.patch("/api/auth/me", { data: { name: "Mira" } })).status(),
  ).toBe(401);
  expect(
    (
      await request.patch("/api/auth/me", {
        headers: { Origin: "https://other.example.test" },
        data: { name: "Mira" },
      })
    ).status(),
  ).toBe(403);

  const credentials = {
    email: "creator@example.test",
    password: "example-password",
  };
  expect(
    (
      await request.post("/api/auth/sign-in", {
        data: { ...credentials, uid: "other" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/auth/sign-in", {
        data: "email=creator@example.test",
      })
    ).status(),
  ).toBe(415);

  for (const action of ["sign-in", "sign-out"]) {
    const response = await request.post(`/api/auth/${action}`, {
      headers: { Origin: "https://other.example.test" },
      data: credentials,
    });
    expect(response.status()).toBe(403);
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await request.post("/api/auth/sign-out", {
      headers: { Origin: "http://127.0.0.1:3123" },
    });
    expect(response.status()).toBe(204);
    expect(response.headers()["set-cookie"]).toContain("Max-Age=0");
  }
});
