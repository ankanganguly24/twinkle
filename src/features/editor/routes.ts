import "server-only";
import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionToken, sameOrigin } from "../account/auth-routes";
import { getIdentity, AccountApiError } from "../account/firebase-api";
import { projectStore } from "../projects/project-store";
import { ProjectError } from "../projects/project-service";
import { body, key } from "../projects/project-routes";
import { projectRef, mediaRef, readMedia } from "../media/media-store";
import {
  draft,
  id,
  changeEdit,
  changeTrack,
  track,
  mix,
  thumbnail,
  validate,
  duration,
  fail,
  kit,
  preset,
  dictionary,
  kinds,
} from "./schema";
import { samples } from "./stock";
import { parseSubtitles } from "./subtitles";
import { runEditorJob, enqueue, exportInfo, accessAssets } from "./jobs";
const headers = { "Cache-Control": "no-store" };
function reply(data: unknown, status = 200, version?: number) {
  return NextResponse.json(data, {
    status,
    headers: {
      ...headers,
      ...(version !== undefined ? { ETag: '"' + version + '"' } : {}),
    },
  });
}
const missing = () => fail("Resource not found.", 404);
const builtins = [
  {
    id: "classic",
    name: "Classic",
    kind: "caption",
    settings: {
      font: "Inter",
      position: "bottom",
      size: 40,
      animation: "none",
    },
  },
  {
    id: "bold",
    name: "Bold",
    kind: "caption",
    settings: { font: "Manrope", bold: true, size: 52, animation: "pop" },
  },
];
const stock = [
  [
    "Fitness demo",
    "b-roll",
    "squat-original.mp4",
    "CRiles23",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:Squats_Wikipedia.webm",
  ],
  [
    "Fitness frame",
    "image",
    "squat-demo.webp",
    "Twinkle / CRiles23",
    "CC BY-SA 3.0",
    "https://commons.wikimedia.org/wiki/File:Squats_Wikipedia.webm",
  ],
].map(([title, type, url, attribution, terms, source]) => ({
  title,
  type,
  url: "/" + url,
  attribution,
  terms,
  source,
}));
const registration = z.strictObject({
  assetId: id,
  projectId: id,
  rights: z.enum(["owned", "licensed"]),
  rightsConfirmed: z.literal(true),
});
async function accountRoute(
  req: NextRequest,
  uid: string,
  action: string,
  item: string | undefined,
  input: unknown,
) {
  const db = projectStore(),
    account = db.collection("accounts").doc(uid),
    method = req.method;
  const q = req.nextUrl.searchParams;
  if (action === "catalog")
    return reply({
      languages: ["English", "Hinglish"],
      effects: kinds,
      transitions: ["fade"],
      motion: ["slide"],
      styles: builtins,
      presets: ["draft", "standard", "quality"],
      formats: ["mp4", "srt", "vtt", "overlay", "thumbnail"],
    });
  if (action === "media-library") {
    const { type, search } = z
      .strictObject({
        type: id.optional(),
        search: z.string().max(100).default(""),
      })
      .parse(Object.fromEntries(q));
    return reply({
      assets: [...stock, ...samples].filter(
        (a) =>
          (!type || a.type === type) &&
          a.title.toLowerCase().includes(search.toLowerCase()),
      ),
    });
  }
  if (action === "dictionary") {
    const ref = account.collection("editorSettings").doc("dictionary");
    if (method === "GET")
      return reply((await ref.get()).data() ?? { entries: [] });
    const data = dictionary.parse(input);
    await ref.set(data);
    return reply(data);
  }
  const col = account.collection(action);
  if (method === "GET") {
    const { type, rights, cursor } = z
      .strictObject({
        type: z.string().max(50).optional(),
        rights: z.enum(["owned", "licensed"]).optional(),
        cursor: id.optional(),
      })
      .parse(Object.fromEntries(q));
    let query = col.orderBy("__name__").limit(51);
    if (cursor) query = query.startAfter(cursor);
    const result = await query.get(),
      docs = result.docs.slice(0, 50);
    const entries = docs.map((x) => ({ ...x.data(), id: x.id }));
    const nextCursor = result.size > 50 ? docs.at(-1)?.id : null;
    if (action === "library") {
      const assets = await Promise.all(
        docs.map(async (x) => {
          const a = registration.parse(x.data());
          const m = await mediaRef(a.assetId).get();
          if (!m.exists) return null;
          const r = readMedia(m.data());
          if (
            r.uid !== uid ||
            r.projectId !== a.projectId ||
            r.state !== "ready" ||
            r.expiresAt <= Date.now() ||
            (type && r.type !== type && !r.type.startsWith(type + "/")) ||
            (rights && rights !== a.rights)
          )
            return null;
          return {
            ...a,
            id: x.id,
            type: r.type,
            name: r.name,
            expiresAt: r.expiresAt,
          };
        }),
      );
      return reply({ assets: assets.filter(Boolean), nextCursor });
    }
    return reply(
      action === "styles"
        ? { styles: [...(!cursor ? builtins : []), ...entries], nextCursor }
        : { kits: entries, nextCursor },
    );
  }
  const registrationData =
    action === "library" && method === "POST"
      ? registration.parse(input)
      : undefined;
  const ref = item
    ? col.doc(item)
    : registrationData
      ? col.doc(registrationData.assetId)
      : col.doc();
  return db.runTransaction(async (tx) => {
    const old = await tx.get(ref);
    if (item && !old.exists) return missing();
    if (method === "DELETE") {
      tx.delete(ref);
      return new NextResponse(null, { status: 204, headers });
    }
    if (registrationData) {
      const m = await tx.get(mediaRef(registrationData.assetId));
      if (!m.exists) return missing();
      const r = readMedia(m.data());
      if (
        r.uid !== uid ||
        r.projectId !== registrationData.projectId ||
        !(await tx.get(projectRef(uid, r.projectId))).exists
      )
        return missing();
      if (r.state !== "ready" || r.expiresAt <= Date.now())
        fail("Asset unavailable.", 410);
      if (old.exists && old.get("rights") !== registrationData.rights)
        fail("Rights conflict.", 409);
      tx.set(ref, registrationData);
      return reply({ ...registrationData, id: ref.id }, 201);
    }
    const patch = z.record(z.string(), z.unknown()).parse(input);
    if (!Object.keys(patch).length) fail();
    const data = { ...old.data(), ...patch };
    if (action === "styles") {
      if (item && patch.settings !== undefined) {
        data.settings = {
          ...preset.parse(old.data()).settings,
          ...z.record(z.string(), z.unknown()).parse(patch.settings),
        };
      }
      const value = preset.parse(data);
      tx.set(ref, value);
      return reply({ ...value, id: ref.id }, item ? 200 : 201);
    }
    const value = kit.parse(data);
    for (const logo of value.logos) {
      const m = await tx.get(mediaRef(logo));
      if (
        !m.exists ||
        m.get("uid") !== uid ||
        m.get("state") !== "ready" ||
        m.get("expiresAt") <= Date.now() ||
        !String(m.get("type")).startsWith("image/")
      )
        return missing();
    }
    for (const s of value.styles)
      if (
        !builtins.some((b) => b.id === s) &&
        !(await tx.get(account.collection("styles").doc(s))).exists
      )
        return missing();
    tx.set(ref, value);
    return reply({ ...value, id: ref.id }, item ? 200 : 201);
  });
}
export async function editor(
  req: NextRequest,
  action: string,
  params: Record<string, string> = {},
) {
  try {
    if (!sameOrigin(req) && req.method !== "GET") fail("Origin denied.", 403);
    const { uid } = await getIdentity(getSessionToken(req));
    for (const value of Object.values(params)) id.parse(value);
    const { projectId: p, item } = params,
      method = req.method;
    const input =
      method === "GET" || method === "DELETE" || action === "restore"
        ? undefined
        : await body(req);
    if (!p) return await accountRoute(req, uid, action, item, input);
    const project = projectRef(uid, p),
      db = projectStore(),
      revisions = project.collection("revisions");
    const parent = await project.get();
    if (!parent.exists) return missing();
    const q = req.nextUrl.searchParams;
    if (action === "exports" || action === "previews") {
      if (method === "POST") {
        const job = await enqueue(uid, p, input, key(req), action);
        if (action === "exports" && input?.format === "thumbnail")
          after(() => runEditorJob(job.jobId));
        return reply(job, 202);
      }
      return await exportInfo(req, uid, p, item);
    }
    if (action === "revisions" && !item) {
      let query = revisions.orderBy("version", "desc").limit(51);
      if (q.has("cursor"))
        query = query.startAfter(
          z.coerce.number().int().positive().parse(q.get("cursor")),
        );
      const result = await query.get();
      return reply({
        revisions: result.docs.slice(0, 50).map((x) => ({
          id: x.id,
          version: x.get("version"),
          createdAt: x.get("createdAt"),
        })),
        nextCursor: result.size > 50 ? result.docs[49].get("version") : null,
      });
    }
    if (action === "transcript") {
      const t = await project
        .collection("transcripts")
        .doc(id.parse(q.get("assetId") ?? "latest"))
        .get();
      if (!t.exists) return missing();
      if (t.get("expiresAt") <= Date.now()) fail("Transcript expired.", 410);
      const source = await mediaRef(id.parse(t.get("assetId"))).get();
      if (
        !source.exists ||
        source.get("uid") !== uid ||
        source.get("projectId") !== p
      )
        return missing();
      if (
        source.get("state") !== "ready" ||
        source.get("expiresAt") <= Date.now()
      )
        fail("Source unavailable.", 410);
      return reply(t.data());
    }
    const head = project.collection("editor").doc("head");
    return await db.runTransaction(async (tx) => {
      if (!(await tx.get(project)).exists) return missing();
      const h = await tx.get(head);
      const version = Number(h.get("version") ?? 0);
      const selected =
        action === "restore" || action === "revisions"
          ? item
          : method === "GET" && q.has("revisionId")
            ? id.parse(q.get("revisionId"))
            : h.get("revisionId");
      const snapshot = selected ? await tx.get(revisions.doc(selected)) : null;
      if (selected && !snapshot?.exists) return missing();
      let d = draft.parse(snapshot?.get("edit") ?? { clips: [] });
      if (method === "GET")
        return reply(
          {
            revisionId: selected ?? null,
            version: snapshot?.get("version") ?? 0,
            ...(action === "captions" ? { tracks: d.tracks } : { edit: d }),
          },
          200,
          snapshot?.get("version") ?? 0,
        );
      if (action === "imports")
        return reply(parseSubtitles(input, duration(d)));
      if (!req.headers.has("if-match")) fail("If-Match required.", 428);
      if (req.headers.get("if-match") !== '"' + version + '"')
        fail("Stale revision.", 412);
      if (action === "edit")
        d = method === "PUT" ? draft.parse(input) : changeEdit(d, input);
      if (action === "mix") d.mix = { ...d.mix, ...mix.parse(input) };
      if (action === "thumbnail") d.thumbnail = thumbnail.parse(input);
      if (action === "captions") {
        const current = d.tracks.find((t) => t.id === item);
        if (!current && method !== "PUT") return missing();
        if (method === "PATCH" && current) changeTrack(current, input);
        else {
          d.tracks = d.tracks.filter((t) => t.id !== item);
          if (method === "PUT")
            d.tracks.push({ ...track.parse(input), id: id.parse(item) });
        }
      }
      d = validate(draft.parse(d));
      await accessAssets(uid, p, d, tx);
      const ref = revisions.doc();
      const info = {
        revisionId: ref.id,
        version: version + 1,
        createdAt: Date.now(),
      };
      tx.create(ref, { ...info, edit: d });
      tx.set(head, info);
      return reply({ ...info, edit: d }, 200, info.version);
    });
  } catch (e) {
    if (e instanceof ProjectError || e instanceof AccountApiError)
      return reply({ error: e.message }, e.status);
    if (e instanceof z.ZodError)
      return reply({ error: "Invalid editor fields." }, 400);
    return reply({ error: "Editor service unavailable." }, 502);
  }
}
