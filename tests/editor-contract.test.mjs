import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("Phase 3 roadmap matches documented HTTP handlers", () => {
  const roadmap = readFileSync("todo.md", "utf8")
    .split("## 3. Editable drafts and export")[1]
    .split("## 4.")[0];
  const docs = readFileSync("api.md", "utf8");
  const endpoints = [
    ...roadmap.matchAll(/^\| (GET|PATCH|PUT|DELETE|POST) \| `([^`]+)`/gm),
  ];
  assert.equal(endpoints.length, 32);
  for (const [, method, path] of endpoints) {
    assert.ok(
      docs.includes("#### `" + method + " " + path + "`"),
      method + " " + path,
    );
    const route = readFileSync(
      "src/app" + path.replaceAll("{", "[").replaceAll("}", "]") + "/route.ts",
      "utf8",
    );
    assert.match(
      route,
      new RegExp("export (?:async )?(?:function|const) " + method + "\\b"),
    );
  }
});
