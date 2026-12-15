import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "live-uploadthing.spec.ts",
  workers: 1,
  timeout: 120000,
  use: {
    baseURL: "http://127.0.0.1:3124",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: "npm run dev -- -p 3124",
    url: "http://127.0.0.1:3124",
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "ignore",
    timeout: 120000,
  },
});
