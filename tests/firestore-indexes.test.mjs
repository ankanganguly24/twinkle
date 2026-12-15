import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = JSON.parse(
  await readFile(new URL("../firestore.indexes.json", import.meta.url), "utf8"),
);

test("Firestore composite indexes cover project and media query shapes", () => {
  const hasIndex = (group, fields) =>
    config.indexes.some(
      (index) =>
        index.collectionGroup === group &&
        index.queryScope === "COLLECTION" &&
        JSON.stringify(
          index.fields.map((field) => [field.fieldPath, field.order]),
        ) === JSON.stringify(fields),
    );
  for (const [sort, direction] of [
    ["updatedAt", "DESCENDING"],
    ["normalizedTitle", "ASCENDING"],
  ]) {
    for (const filters of [["folderId"], ["status"], ["folderId", "status"]]) {
      const fields = [
        ...filters.map((field) => [field, "ASCENDING"]),
        [sort, direction],
      ];
      assert.ok(hasIndex("projects", fields), JSON.stringify(fields));
    }
  }
  for (const fields of [
    ["uid", "projectId"],
    ["state", "nextCleanupAt"],
  ]) {
    assert.ok(
      hasIndex(
        "mediaRecords",
        fields.map((field) => [field, "ASCENDING"]),
      ),
    );
  }
  assert.ok(
    hasIndex("mediaJobs", [
      ["state", "ASCENDING"],
      ["leaseUntil", "ASCENDING"],
    ]),
  );
  assert.ok(
    config.fieldOverrides.some(
      (entry) =>
        entry.collectionGroup === "projects" &&
        entry.fieldPath === "brief" &&
        entry.indexes.length === 0,
    ),
  );
});

test("large editor payloads are excluded from Firestore indexing", () => {
  for (const [collectionGroup, fieldPath] of [
    ["revisions", "edit"],
    ["editorOutputs", "edit"],
    ["editorOutputs", "opts"],
    ["editorOutputs", "processInput"],
    ["mediaJobs", "result"],
    ["transcripts", "words"],
    ["editorSettings", "entries"],
  ]) {
    assert.ok(
      config.fieldOverrides.some(
        (entry) =>
          entry.collectionGroup === collectionGroup &&
          entry.fieldPath === fieldPath &&
          entry.indexes.length === 0,
      ),
      collectionGroup + "." + fieldPath,
    );
  }
});
