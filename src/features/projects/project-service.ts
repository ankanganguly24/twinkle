import "server-only";
import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { FieldPath, projectStore } from "./project-store";
import {
  briefSchema,
  resourceId,
  type ProjectCreate,
  type ProjectPatch,
  type ProjectList,
  type FolderPatch,
} from "./project-schema";

export class ProjectError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const projectSchema = z.object({
  title: z.string(),
  normalizedTitle: z.string(),
  status: z.enum(["draft", "archived"]),
  folderId: resourceId.nullable(),
  brief: briefSchema.nullable(),
  schemaVersion: z.literal(1),
  version: z.number().int().positive(),
  mediaCount: z.number().int().nonnegative().default(0),
  createdAt: z.number(),
  updatedAt: z.number(),
});
const folderSchema = z.object({
  name: z.string(),
  normalizedName: z.string(),
  order: z.number(),
  projectCount: z.number().int().nonnegative(),
  version: z.number().int().positive(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
const receiptSchema = z.object({ hash: z.string(), id: resourceId });
const cursorSchema = z.object({
  scope: z.string(),
  value: z.union([z.string(), z.number()]),
  id: resourceId,
});
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const normalize = (value: string) =>
  value.normalize("NFKC").toLocaleLowerCase("en-US");
const missing = () => new ProjectError(404, "Resource not found.");
const conflict = () =>
  new ProjectError(409, "Request conflicts with an earlier operation.");
const collection = (
  uid: string,
  name: "projects" | "projectFolders" | "projectOperations",
) => projectStore().collection("accounts").doc(uid).collection(name);
const readProject = (data: unknown) => projectSchema.parse(data);
const readFolder = (data: unknown) => folderSchema.parse(data);
const summary = (id: string, project: z.infer<typeof projectSchema>) => ({
  id,
  title: project.title,
  status: project.status,
  folderId: project.folderId,
  hasBrief: project.brief !== null,
  mediaCount: project.mediaCount,
  version: project.version,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
});

export async function getProject(uid: string, id: string) {
  const doc = await collection(uid, "projects").doc(id).get();
  if (!doc.exists) throw missing();
  return { id, ...readProject(doc.data()) };
}

export async function createProject(
  uid: string,
  input: ProjectCreate,
  key: string,
  duplicateId?: string,
) {
  const db = projectStore();
  const projects = collection(uid, "projects");
  const ref = projects.doc();
  const receipt = collection(uid, "projectOperations").doc(hash(key));
  const requestHash = hash(JSON.stringify({ input, duplicateId }));
  return db.runTransaction(async (tx) => {
    const previous = await tx.get(receipt);
    if (previous.exists) {
      const saved = receiptSchema.parse(previous.data());
      if (saved.hash !== requestHash) throw conflict();
      const result = await tx.get(projects.doc(saved.id));
      if (!result.exists) throw missing();
      return { id: result.id, ...readProject(result.data()) };
    }
    let data = input;
    if (duplicateId) {
      const source = await tx.get(projects.doc(duplicateId));
      if (!source.exists) throw missing();
      const original = readProject(source.data());
      data = {
        title: (original.title + " copy").slice(0, 120),
        brief: original.brief,
        folderId: original.folderId,
      };
    }
    const folder = data.folderId
      ? collection(uid, "projectFolders").doc(data.folderId)
      : null;
    const folderDoc = folder ? await tx.get(folder) : null;
    if (folder && !folderDoc?.exists) throw missing();
    const folderData = folderDoc ? readFolder(folderDoc.data()) : null;
    if (folderData && folderData.projectCount >= 100) throw conflict();
    const now = Date.now();
    const project = {
      title: data.title,
      normalizedTitle: normalize(data.title),
      brief: data.brief ?? null,
      folderId: data.folderId ?? null,
      status: "draft" as const,
      schemaVersion: 1 as const,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    tx.set(ref, project);
    if (folder && folderData)
      tx.update(folder, {
        projectCount: folderData.projectCount + 1,
        version: folderData.version + 1,
        updatedAt: now,
      });
    tx.set(receipt, {
      hash: requestHash,
      id: ref.id,
      expiresAt: Timestamp.fromMillis(now + 86400000),
    });
    return { id: ref.id, ...project };
  });
}

export async function changeProject(
  uid: string,
  id: string,
  patch: ProjectPatch | null,
  version?: number,
) {
  const db = projectStore();
  const ref = collection(uid, "projects").doc(id);
  return db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) {
      if (patch === null) return null;
      throw missing();
    }
    const current = readProject(doc.data());
    if (!patch && current.mediaCount > 0)
      throw new ProjectError(409, "Remove project media before deleting the project.");
    if (patch && version !== current.version)
      throw new ProjectError(412, "Project has changed.");
    const nextFolder = patch
      ? patch.folderId === undefined
        ? current.folderId
        : patch.folderId
      : null;
    const folders = collection(uid, "projectFolders");
    const oldRef =
      current.folderId && current.folderId !== nextFolder
        ? folders.doc(current.folderId)
        : null;
    const newRef =
      nextFolder && nextFolder !== current.folderId
        ? folders.doc(nextFolder)
        : null;
    const oldDoc = oldRef ? await tx.get(oldRef) : null;
    const newDoc = newRef ? await tx.get(newRef) : null;
    if ((oldRef && !oldDoc?.exists) || (newRef && !newDoc?.exists))
      throw missing();
    const oldFolder = oldDoc ? readFolder(oldDoc.data()) : null;
    const newFolder = newDoc ? readFolder(newDoc.data()) : null;
    if (newFolder && newFolder.projectCount >= 100) throw conflict();
    const now = Date.now();
    if (oldRef && oldFolder)
      tx.update(oldRef, {
        projectCount: oldFolder.projectCount - 1,
        version: oldFolder.version + 1,
        updatedAt: now,
      });
    if (newRef && newFolder)
      tx.update(newRef, {
        projectCount: newFolder.projectCount + 1,
        version: newFolder.version + 1,
        updatedAt: now,
      });
    if (!patch) {
      tx.delete(ref);
      return null;
    }
    const updated = {
      ...current,
      ...patch,
      normalizedTitle: normalize(patch.title ?? current.title),
      version: current.version + 1,
      updatedAt: now,
    };
    tx.set(ref, updated);
    return { id, ...updated };
  });
}

export async function listProjects(uid: string, input: ProjectList) {
  const { limit, sort, folderId, status, search, cursor } = input;
  const scope = hash(JSON.stringify({ uid, sort, folderId, status, search }));
  const field = sort === "recent" ? "updatedAt" : "normalizedTitle";
  const direction = sort === "recent" ? "desc" : "asc";
  let query: FirebaseFirestore.Query = collection(uid, "projects");
  if (folderId) query = query.where("folderId", "==", folderId);
  if (status) query = query.where("status", "==", status);
  if (search)
    query = query
      .where("normalizedTitle", ">=", normalize(search))
      .where("normalizedTitle", "<=", normalize(search) + "\uf8ff");
  query = query
    .orderBy(field, direction)
    .orderBy(FieldPath.documentId(), direction);
  if (cursor) {
    let parsed: z.infer<typeof cursorSchema>;
    try {
      parsed = cursorSchema.parse(
        JSON.parse(Buffer.from(cursor, "base64url").toString()),
      );
    } catch {
      throw new ProjectError(400, "Invalid cursor.");
    }
    if (
      parsed.scope !== scope ||
      typeof parsed.value !== (sort === "recent" ? "number" : "string")
    )
      throw new ProjectError(400, "Invalid cursor.");
    query = query.startAfter(parsed.value, parsed.id);
  }
  const result = await query.limit(limit + 1).get();
  const docs = result.docs.slice(0, limit);
  const last = docs.at(-1);
  const lastData = last ? readProject(last.data()) : null;
  const nextCursor =
    result.size > limit && last && lastData
      ? Buffer.from(
          JSON.stringify({
            scope,
            value:
              sort === "recent" ? lastData.updatedAt : lastData.normalizedTitle,
            id: last.id,
          }),
        ).toString("base64url")
      : null;
  return {
    projects: docs.map((doc) => summary(doc.id, readProject(doc.data()))),
    nextCursor,
  };
}

export async function listFolders(uid: string) {
  const result = await collection(uid, "projectFolders").orderBy("order").get();
  return {
    folders: result.docs.map((doc) => ({
      id: doc.id,
      ...readFolder(doc.data()),
    })),
  };
}

export async function createFolder(uid: string, name: string, key: string) {
  const db = projectStore();
  const ref = collection(uid, "projectFolders").doc();
  const receipt = collection(uid, "projectOperations").doc(hash(key));
  const requestHash = hash(JSON.stringify({ name, operation: "folder" }));
  return db.runTransaction(async (tx) => {
    const previous = await tx.get(receipt);
    if (previous.exists) {
      const saved = receiptSchema.parse(previous.data());
      if (saved.hash !== requestHash) throw conflict();
      const result = await tx.get(
        collection(uid, "projectFolders").doc(saved.id),
      );
      if (!result.exists) throw missing();
      return { id: result.id, ...readFolder(result.data()) };
    }
    const now = Date.now();
    const folder = {
      name,
      normalizedName: normalize(name),
      order: 0,
      projectCount: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    tx.set(ref, folder);
    tx.set(receipt, {
      hash: requestHash,
      id: ref.id,
      expiresAt: Timestamp.fromMillis(now + 86400000),
    });
    return { id: ref.id, ...folder };
  });
}

export async function changeFolder(
  uid: string,
  id: string,
  patch: FolderPatch | null,
) {
  const db = projectStore();
  const ref = collection(uid, "projectFolders").doc(id);
  return db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) {
      if (!patch) return null;
      throw missing();
    }
    const current = readFolder(doc.data());
    const projects = !patch
      ? await tx.get(
          collection(uid, "projects").where("folderId", "==", id).limit(101),
        )
      : null;
    if (projects && projects.size > 100) throw conflict();
    const now = Date.now();
    if (!patch) {
      projects?.docs.forEach((project) =>
        tx.update(project.ref, {
          folderId: null,
          version: readProject(project.data()).version + 1,
          updatedAt: now,
        }),
      );
      tx.delete(ref);
      return null;
    }
    const updated = {
      ...current,
      ...patch,
      normalizedName: normalize(patch.name ?? current.name),
      version: current.version + 1,
      updatedAt: now,
    };
    tx.set(ref, updated);
    return { id, ...updated };
  });
}
