import { expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Firestore } from "firebase-admin/firestore";
export async function editorWorkflow(
  request: APIRequestContext,
  owner: Record<string, string>,
  other: Record<string, string>,
  p: string,
  assetId: string,
  secret: string,
  db: Firestore,
  dir: string,
) {
  const base = "/api/projects/" + p;
  let version = 0;
  async function call(
    method: string,
    path: string,
    data?: unknown,
    status = 200,
    headers = owner,
  ) {
    const response = await request.fetch(
      path.startsWith("/api/") ? path : base + path,
      { method, data, headers },
    );
    expect(response.status(), method + " " + path.split("?")[0]).toBe(status);
    return status === 204 ? {} : response.json();
  }
  const keyed = () => ({ ...owner, "Idempotency-Key": randomUUID() });
  async function edit(method: string, path: string, data?: unknown) {
    const result = await call(method, path, data, 200, {
      ...owner,
      "If-Match": '"' + version + '"',
    });
    expect(result.version).toBe(++version);
    return result;
  }
  await call("GET", "/edit", undefined, 404, other);
  await call("GET", "/edit");
  const clip = { id: "one", assetId, startMs: 0, endMs: 3000 };
  await call("PUT", "/edit", { clips: [clip] }, 428);
  await call("PUT", "/edit", { clips: [{ ...clip, endMs: 180000 }] }, 400, {
    ...owner,
    "If-Match": '"0"',
  });
  const initial = await edit("PUT", "/edit", { clips: [clip] });
  await call("PATCH", "/edit", {}, 412, { ...owner, "If-Match": '"0"' });
  await edit("PATCH", "/edit", {
    operations: [
      { op: "trim", id: "one", startMs: 100, endMs: 2800 },
      { op: "split", id: "one", atMs: 1200, newId: "two" },
      { op: "combine", id: "one" },
      {
        op: "element",
        element: {
          id: "heading",
          kind: "title",
          text: "Test title",
          startMs: 0,
          endMs: 500,
        },
      },
    ],
  });
  const imported = await call("POST", "/captions/imports", {
    language: "en",
    content:
      "WEBVTT\n\n00:00.100 --> 00:01.000\nReady\n\n00:00.500 --> 00:05.000\nOverlap",
  });
  expect(imported.issues.length).toBe(1);
  await edit("PUT", "/captions/en", {
    ...imported.track,
    style: { font: "Manrope", animation: "pop", bold: true, color: "#ffdd00" },
  });
  await edit("PATCH", "/captions/en", {
    operations: [{ op: "replace", find: "Ready", replacement: "Go" }],
  });
  await edit("PATCH", "/audio-mix", {
    voice: 0.6,
    fadeInMs: 50,
    fadeOutMs: 100,
  });
  const saved = await edit("PUT", "/thumbnail", {
    frameMs: 200,
    title: "Demo",
  });
  await edit("DELETE", "/captions/en");
  expect((await call("GET", "/captions")).tracks).toHaveLength(0);
  await edit("POST", "/revisions/" + initial.revisionId + "/restore");
  expect((await call("GET", "/revisions")).revisions.length).toBe(version);
  expect(
    (await call("GET", "/revisions/" + saved.revisionId)).edit.tracks[0].cues[0]
      .text,
  ).toBe("Go");
  await call("GET", "/revisions/" + saved.revisionId, undefined, 404, other);
  await call("GET", "/api/editor/catalog");
  for (const type of ["image", "b-roll", "gif", "music", "sound-effect"]) {
    const { assets } = await call("GET", "/api/media-library?type=" + type);
    expect(assets[0]).toMatchObject({
      type,
      terms: expect.any(String),
      attribution: expect.any(String),
    });
  }
  await call(
    "POST",
    "/processing-jobs",
    { assetId, operation: "generate_captions" },
    409,
    keyed(),
  );
  await call(
    "POST",
    "/exports",
    { revisionId: saved.revisionId, original: true },
    400,
    keyed(),
  );
  await call("PUT", "/api/dictionary", {
    entries: [{ term: "twinkle", spelling: "Twinkle" }],
  });
  await call("GET", "/api/dictionary");
  await call(
    "POST",
    "/api/library/assets",
    { projectId: p, assetId, rights: "owned", rightsConfirmed: true },
    201,
  );
  expect(
    (await call("GET", "/api/library/assets?type=video")).assets.length,
  ).toBe(1);
  for (const name of ["styles", "brand-kits"]) {
    const path = "/api/" + name;
    const obj = await call(
      "POST",
      path,
      {
        name: "Test",
        ...(name === "styles"
          ? { kind: "caption", settings: { font: "Inter" } }
          : {}),
      },
      201,
    );
    await call("GET", path);
    const patched = await call("PATCH", path + "/" + obj.id, {
      name: "Changed",
      ...(name === "styles" ? { settings: { size: 36 } } : {}),
    });
    if (name === "styles")
      expect(patched.settings).toMatchObject({ font: "Inter", size: 36 });
    await call("DELETE", path + "/" + obj.id, undefined, 404, other);
    await call("DELETE", path + "/" + obj.id, undefined, 204);
  }
  console.log("Revision, caption, ownership and library checks passed");
  const maintain = async () => {
    const r = await request.post("/api/media-maintenance", {
      headers: { Authorization: "Bearer " + secret },
      timeout: 90000,
    });
    expect(r.status()).toBe(200);
  };
  for (const format of [
    "mp4",
    "preview",
    "srt",
    "vtt",
    "thumbnail",
    "overlay",
    "transcribe",
    "generate_captions",
    "suggest_cuts",
    "clean_audio",
  ]) {
    const processJob = [
      "transcribe",
      "generate_captions",
      "suggest_cuts",
      "clean_audio",
    ].includes(format);
    const path = processJob
      ? "/processing-jobs"
      : format === "preview"
        ? "/previews"
        : "/exports";
    const data = processJob
      ? { assetId, operation: format }
      : {
          revisionId: saved.revisionId,
          resolution: "360p",
          format: format === "preview" ? "mp4" : format,
        };
    const headers = keyed();
    const { jobId } = await call("POST", path, data, 202, headers);
    expect((await call("POST", path, data, 202, headers)).jobId).toBe(jobId);
    const detail = "/exports/" + jobId;
    await call("GET", detail, undefined, 404, other);
    if (format === "mp4") {
      await call("POST", "/jobs/" + jobId + "/cancel");
      await call("POST", "/jobs/" + jobId + "/retry", undefined, 202);
    }
    await maintain();
    await expect.poll(async () => {
      const job = await call("GET", detail);
      return ["succeeded", "failed", "canceled"].includes(job.state);
    }, { timeout: 30000 }).toBe(true);
    const done = await call("GET", detail);
    expect(done.state, format).toBe("succeeded");
    if (format === "transcribe")
      expect((await call("GET", "/transcript")).words.length).toBeGreaterThan(
        0,
      );
    if (format === "generate_captions")
      expect(done.result.track.cues.length).toBeGreaterThan(0);
    if (format === "suggest_cuts")
      expect(Array.isArray(done.result.cuts)).toBe(true);
    if (!processJob || format === "clean_audio") {
      expect(
        (await request.get(done.downloadUrl, { headers: other })).status(),
      ).toBe(404);
      expect(
        (
          await request.get(done.downloadUrl + "invalid", { headers: owner })
        ).status(),
      ).toBe(403);
      const res = await request.get(done.downloadUrl, { headers: owner });
      expect(res.status()).toBe(200);
      const bytes = await res.body();
      expect(bytes.length).toBeGreaterThan(10);
      if (format === "mp4" || format === "preview") {
        const file = dir + "/" + format + ".mp4";
        await writeFile(file, bytes);
        const probe = await promisify(execFile)(
          process.env.FFPROBE_PATH || "ffprobe",
          [
            "-v",
            "error",
            "-show_entries",
            "stream=width,height:format=duration",
            "-of",
            "json",
            file,
          ],
        );
        const info = JSON.parse(probe.stdout);
        expect(info.streams[0]).toMatchObject({ width: 360, height: 640 });
        expect(Number(info.format.duration)).toBeCloseTo(2.7, 1);
        expect(
          (
            await request.get(done.downloadUrl, {
              headers: { ...owner, Range: "bytes=0-19" },
            })
          ).status(),
        ).toBe(206);
      }
      if (["srt", "vtt"].includes(format))
        expect(bytes.toString()).toContain("Go");
      await db
        .collection("mediaJobs")
        .doc(jobId)
        .update({ expiresAt: Date.now() - 1 });
      await call("GET", detail, undefined, 410);
      expect(
        (await request.get(done.downloadUrl, { headers: owner })).status(),
      ).toBe(410);
    }
    await db
      .collection("editorOutputs")
      .doc(jobId)
      .update({ expiresAt: Date.now() - 1 });
    await maintain();
    console.log("Verified " + format);
  }
  const auto = await call("POST", "/processing-jobs", {
    operation: "auto_edit", assetId,
    autoEdit: { templateId: "fast-fitness-tip", templateVersion: 1, baseVersion: version, allowAI: false },
  }, 202, keyed());
  await maintain();
  const proposalPath = "/exports/" + auto.jobId;
  await expect.poll(async () => (await call("GET", proposalPath)).state, { timeout: 20000 }).toBe("succeeded");
  const firstCut = await edit("PATCH", "/edit", { action: "applyFirstCut", jobId: auto.jobId });
  expect(firstCut.edit.tracks[0].cues.length).toBeGreaterThan(0);
  expect(firstCut.edit.elements[0].enabled).toBe(false);
  await edit("PATCH", "/edit", { action: "setCaptionPosition", position: "top" });
  const zoomed = await edit("PATCH", "/edit", { action: "setZoom", enabled: true });
  const autoExport = await call("POST", "/exports", { revisionId: zoomed.revisionId, format: "mp4", resolution: "360p" }, 202, keyed());
  const autoPath = "/exports/" + autoExport.jobId;
  await expect.poll(async () => (await call("GET", autoPath)).state, { timeout: 20000 }).toBe("succeeded");
  const completedAuto = await call("GET", autoPath);
  expect(completedAuto.state).toBe("succeeded");
  expect(completedAuto.revisionId).toBe(zoomed.revisionId);
  const mp4 = await request.get(completedAuto.downloadUrl, { headers: owner });
  expect(mp4.status()).toBe(200);
  expect(mp4.headers()["content-type"]).toBe("video/mp4");
  expect((await mp4.body()).length).toBeGreaterThan(1000);
  for (const id of [auto.jobId, autoExport.jobId]) {
    await db.collection("editorOutputs").doc(id).update({ expiresAt: Date.now() - 1 });
  }
  await maintain();
  await call("GET", "/exports");
  await call("DELETE", "/api/library/assets/" + assetId, undefined, 404, other);
  await call("DELETE", "/api/library/assets/" + assetId, undefined, 204);
  expect((await call("GET", "/api/library/assets")).assets).toHaveLength(0);
}
