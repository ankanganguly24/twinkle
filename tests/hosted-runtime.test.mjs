import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import config from "../next.config.ts";

const require = createRequire(import.meta.url);
const picomatch = require("next/dist/compiled/picomatch");

test("the media and nested editor route traces include native binary metadata", () => {
  for (const route of ["/api/uploadthing", "/api/projects/[projectId]/exports", "/api/projects/[projectId]/processing-jobs"]) {
    const files = Object.entries(config.outputFileTracingIncludes)
      .filter(([pattern]) => picomatch(pattern)(route))
      .flatMap(([, includes]) => includes);
    for (const dependency of ["ffmpeg", "ffprobe"]) {
      for (const file of [dependency, "package.json"]) {
        const runtimePath = `node_modules/@${dependency}-installer/linux-x64/${file}`;
        assert.ok(files.some(pattern => picomatch(pattern.replace(/^\.\//, ""))(runtimePath)), `${route} must trace ${runtimePath}`);
      }
    }
  }
});
