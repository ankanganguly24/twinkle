import { z } from "zod";
import { languages } from "../account/profile";

export const resourceId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const title = z.string().trim().min(1).max(120);
const reference = z.strictObject({
  id: z.string().max(120),
  title,
  source: z.string().max(120),
  url: z
    .url()
    .max(2048)
    .refine((url) => URL.canParse(url) && new URL(url).protocol === "https:"),
  date: z.string().max(40),
  dateLabel: z.enum(["Updated", "Published", "Reviewed"]),
  takeaway: z.string().max(1000),
});
export const briefSchema = z.strictObject({
  title,
  script: z.string().max(16000),
  shots: z.array(z.string().max(1000)).max(30),
  why: z.string().max(1000),
  captionLanguage: z.enum(languages),
  audience: z.string().max(240).optional(),
  experience: z.string().max(240).optional(),
  reference: reference.optional(),
  directions: z.string().max(8000).optional(),
});
export const createProjectSchema = z.strictObject({
  title,
  brief: briefSchema.nullable().optional(),
  folderId: resourceId.nullable().optional(),
});
export const projectPatchSchema = z
  .strictObject({
    title: title.optional(),
    brief: briefSchema.nullable().optional(),
    status: z.enum(["draft", "archived"]).optional(),
    folderId: resourceId.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export const folderCreateSchema = z.strictObject({ name: title });
export const folderPatchSchema = z
  .strictObject({
    name: title.optional(),
    order: z.number().int().min(0).max(10000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export const projectListSchema = z
  .strictObject({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().max(2048).optional(),
    folderId: resourceId.optional(),
    status: z.enum(["draft", "archived"]).optional(),
    search: z.string().trim().min(1).max(120).optional(),
    sort: z.enum(["recent", "title"]).default("recent"),
  })
  .refine((value) => !value.search || value.sort === "title");
export type ProjectCreate = z.infer<typeof createProjectSchema>;
export type ProjectPatch = z.infer<typeof projectPatchSchema>;
export type ProjectList = z.infer<typeof projectListSchema>;
export type FolderPatch = z.infer<typeof folderPatchSchema>;
