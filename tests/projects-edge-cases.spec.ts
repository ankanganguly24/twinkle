import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("invalid reference URLs return validation errors", async ({ request }) => {
  const { headers } = await createUser(request);
  const brief = {
    title: "Squat",
    script: "",
    shots: [],
    why: "",
    captionLanguage: "English",
    reference: {
      id: "ref",
      title: "Source",
      source: "Library",
      url: "",
      date: "",
      dateLabel: "Reviewed",
      takeaway: "",
    },
  };
  for (const url of ["invalid", "http://example.test", "javascript:alert(1)"]) {
    const result = await request.post("/api/projects", {
      headers: { ...headers, "Idempotency-Key": randomUUID() },
      data: {
        title: "Squat",
        brief: { ...brief, reference: { ...brief.reference, url } },
      },
    });
    expect(result.status(), url).toBe(400);
  }
});

test.skip(
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1",
  "Firebase emulators required",
);

async function createUser(request: APIRequestContext) {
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
  const { localId, idToken } = await response.json();
  return {
    uid: localId as string,
    headers: { Authorization: "Bearer " + idToken },
  };
}

test("all project routes reject missing and invalid authentication", async ({
  request,
}) => {
  const routes = [
    ["GET", "/api/projects"],
    ["POST", "/api/projects"],
    ["GET", "/api/projects/missing"],
    ["PATCH", "/api/projects/missing"],
    ["DELETE", "/api/projects/missing"],
    ["POST", "/api/projects/missing/duplicate"],
    ["GET", "/api/project-folders"],
    ["POST", "/api/project-folders"],
    ["PATCH", "/api/project-folders/missing"],
    ["DELETE", "/api/project-folders/missing"],
  ];
  for (const [method, path] of routes) {
    const invalidHeaders: Record<string, string>[] = [
      {},
      { Authorization: "Bearer invalid" },
    ];
    for (const headers of invalidHeaders) {
      const response = await request.fetch(path, { method, headers });
      expect(response.status(), method + " " + path).toBe(401);
      expect(response.headers()["cache-control"]).toContain("no-store");
    }
  }
});

test("validation rejects invalid bodies, headers, origins and queries", async ({
  request,
}) => {
  const { headers } = await createUser(request);
  const keyed = { ...headers, "Idempotency-Key": randomUUID() };
  expect(
    (
      await request.post("/api/projects", { headers, data: { title: "Valid" } })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/projects", {
        headers: keyed,
        data: { title: "", owner: "other" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/projects", {
        headers: { ...keyed, "Content-Type": "text/plain" },
        data: "x",
      })
    ).status(),
  ).toBe(415);
  expect(
    (
      await request.post("/api/projects", {
        headers: { ...keyed, "Content-Type": "application/json" },
        data: "{broken",
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/projects", {
        headers: keyed,
        data: { title: "x".repeat(70000) },
      })
    ).status(),
  ).toBe(413);
  expect(
    (
      await request.post("/api/projects", {
        headers: { ...keyed, Origin: "https://evil.example" },
        data: { title: "Valid" },
      })
    ).status(),
  ).toBe(403);
  for (const query of [
    "limit=0",
    "limit=51",
    "limit=1&limit=2",
    "sort=wrong",
    "search=test",
    "cursor=invalid",
    "unknown=x",
  ]) {
    expect(
      (await request.get("/api/projects?" + query, { headers })).status(),
      query,
    ).toBe(400);
  }
  const created = await request.post("/api/projects", {
    headers: keyed,
    data: { title: "Valid" },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const url = "/api/projects/" + id;
  expect(
    (await request.patch(url, { headers, data: { title: "New" } })).status(),
  ).toBe(428);
  expect(
    (
      await request.patch(url, {
        headers: { ...headers, "If-Match": "1" },
        data: { title: "New" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.patch(url, {
        headers: { ...headers, "If-Match": '"1"' },
        data: {},
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.patch(url, {
        headers: { ...headers, "If-Match": '"1"' },
        data: { version: 999 },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.patch(url, {
        headers: { ...headers, "If-Match": '"1"' },
        data: { folderId: "missing" },
      })
    ).status(),
  ).toBe(404);
});

test("pagination, search, folder lifecycle and cross-account isolation", async ({
  request,
}) => {
  const owner = await createUser(request);
  const stranger = await createUser(request);
  const folderKey = { ...owner.headers, "Idempotency-Key": randomUUID() };
  const folderResponse = await request.post("/api/project-folders", {
    headers: folderKey,
    data: { name: "Training" },
  });
  expect(folderResponse.status()).toBe(201);
  const { id: folderId } = await folderResponse.json();
  expect(
    (
      await (
        await request.post("/api/project-folders", {
          headers: folderKey,
          data: { name: "Training" },
        })
      ).json()
    ).id,
  ).toBe(folderId);
  expect(
    (
      await request.patch("/api/project-folders/" + folderId, {
        headers: owner.headers,
        data: { name: "Strength", order: 4 },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.patch("/api/project-folders/" + folderId, {
        headers: stranger.headers,
        data: { name: "Taken" },
      })
    ).status(),
  ).toBe(404);
  const ids: string[] = [];
  for (const title of ["Squat A", "Squat B", "Warmup"]) {
    const result = await request.post("/api/projects", {
      headers: { ...owner.headers, "Idempotency-Key": randomUUID() },
      data: { title },
    });
    expect(result.status()).toBe(201);
    ids.push((await result.json()).id);
  }
  const moved = await request.patch("/api/projects/" + ids[0], {
    headers: { ...owner.headers, "If-Match": '"1"' },
    data: { folderId, status: "archived" },
  });
  expect(moved.status()).toBe(200);
  const filtered = await request.get(
    "/api/projects?folderId=" + folderId + "&status=archived",
    { headers: owner.headers },
  );
  expect(
    (await filtered.json()).projects.map(
      (project: { id: string }) => project.id,
    ),
  ).toEqual([ids[0]]);
  const first = await (
    await request.get("/api/projects?sort=title&limit=1", {
      headers: owner.headers,
    })
  ).json();
  expect(first.projects).toHaveLength(1);
  const second = await (
    await request.get(
      "/api/projects?sort=title&limit=1&cursor=" +
        encodeURIComponent(first.nextCursor),
      { headers: owner.headers },
    )
  ).json();
  expect(second.projects[0].id).not.toBe(first.projects[0].id);
  expect(
    (
      await request.get(
        "/api/projects?sort=title&limit=1&cursor=" +
          encodeURIComponent(first.nextCursor),
        { headers: stranger.headers },
      )
    ).status(),
  ).toBe(400);
  const search = await (
    await request.get("/api/projects?sort=title&search=squat", {
      headers: owner.headers,
    })
  ).json();
  expect(search.projects).toHaveLength(2);
  expect(
    (
      await request.post("/api/projects/" + ids[0] + "/duplicate", {
        headers: { ...stranger.headers, "Idempotency-Key": randomUUID() },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.post("/api/projects", {
        headers: { ...stranger.headers, "Idempotency-Key": randomUUID() },
        data: { title: "Wrong folder", folderId },
      })
    ).status(),
  ).toBe(404);
  const folders = await (
    await request.get("/api/project-folders", { headers: owner.headers })
  ).json();
  expect(folders.folders[0].projectCount).toBe(1);
  expect(
    (
      await request.delete("/api/project-folders/" + folderId, {
        headers: stranger.headers,
      })
    ).status(),
  ).toBe(204);
  expect(
    (
      await request.delete("/api/project-folders/" + folderId, {
        headers: owner.headers,
      })
    ).status(),
  ).toBe(204);
  const unfiled = await (
    await request.get("/api/projects/" + ids[0], { headers: owner.headers })
  ).json();
  expect(unfiled.folderId).toBeNull();
  expect(unfiled.version).toBe(3);
  const direct =
    "http://127.0.0.1:8080/v1/projects/demo-twinkle/databases/(default)/documents/accounts/" +
    owner.uid +
    "/projects/" +
    ids[0];
  expect((await request.get(direct, { headers: owner.headers })).status()).toBe(
    403,
  );
  expect(
    (
      await request.patch(direct, {
        headers: owner.headers,
        data: { fields: { title: { stringValue: "Bypass" } } },
      })
    ).status(),
  ).toBe(403);
});

test("concurrent retries and edits preserve a single consistent result", async ({
  request,
}) => {
  const { headers } = await createUser(request);
  const keyed = { ...headers, "Idempotency-Key": randomUUID() };
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      request.post("/api/projects", {
        headers: keyed,
        data: { title: "Concurrent" },
      }),
    ),
  );
  expect(results.map((result) => result.status())).toEqual([
    201, 201, 201, 201,
  ]);
  const ids = await Promise.all(
    results.map(async (result) => (await result.json()).id as string),
  );
  expect(new Set(ids).size).toBe(1);
  const edits = await Promise.all(
    ["A", "B"].map((title) =>
      request.patch("/api/projects/" + ids[0], {
        headers: { ...headers, "If-Match": '"1"' },
        data: { title },
      }),
    ),
  );
  expect(edits.map((result) => result.status()).sort()).toEqual([200, 412]);
  expect(
    (await request.delete("/api/projects/" + ids[0], { headers })).status(),
  ).toBe(204);
  expect(
    (
      await request.post("/api/projects", {
        headers: keyed,
        data: { title: "Concurrent" },
      })
    ).status(),
  ).toBe(404);
});
