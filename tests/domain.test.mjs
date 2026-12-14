import test from "node:test";
import assert from "node:assert/strict";
import { quote, features, plans } from "../src/features/pricing/catalog.ts";
import { profileSchema } from "../src/features/account/profile.ts";
import { direction } from "../src/features/studio/direction.ts";
import fs from "node:fs";
test("every feature is sold separately on every plan", () => {
  for (const { name, uses, discount } of plans)
    for (const f of features) {
      assert.equal(
        quote({ plan: name, items: [f.id] }).amount,
        Math.round(f.price * uses * (1 - discount / 100)),
      );
    }
});
test("round the entire pack only once", () =>
  assert.equal(
    quote({ plan: "Weekly", items: ["captions", "cut"] }).amount,
    333,
  ));
test("reject tampering", () => {
  for (const items of [[], ["cut", "cut"], ["unknown"]])
    assert.throws(() => quote({ plan: "Single", items }));
  assert.throws(() => quote({ plan: "Single", items: ["cut"], amount: 1 }));
});
test("profile rejects unexpected permissions and tailors the shot list", () => {
  const profile = profileSchema.parse({
    name: " Ankan ",
    niche: "Fitness",
    language: "English",
    format: "Silent vlog",
  });
  assert.equal(profile.name, "Ankan");
  assert.equal(
    profileSchema.safeParse({ ...profile, admin: true }).success,
    false,
  );
  assert.match(direction(profile, true)[0][1], /gym bag/);
  assert.notDeepEqual(direction(profile, false), direction(profile, true));
});
test("no component palette literals or new font loaders", () => {
  for (const path of fs
    .readdirSync("src", { recursive: true })
    .filter((f) => /\.(tsx?|css)$/.test(f))) {
    const code = fs.readFileSync("src/" + path, "utf8");
    if (path !== "app/globals.css")
      assert.doesNotMatch(
        code,
        /#(?:[0-9a-f]{3,8})\b|\b(?:rgb|hsl|oklch)a?\(/i,
        path,
      );
    assert.doesNotMatch(
      code,
      /\b(?:gray|slate|neutral|stone|zinc|red|blue|orange|green|rose|sky|cyan|lime|purple|teal|violet|indigo|pink|yellow|emerald|amber|fuchsia)-\d{2,3}|(?:text|bg|border)-(?:black|white)\b/,
      path,
    );
    if (path !== "app/layout.tsx")
      assert.doesNotMatch(code, /next\/font|@font-face/, path);
  }
});
