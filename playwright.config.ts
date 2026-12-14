import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: {
    baseURL: "http://127.0.0.1:3123",
    launchOptions: { executablePath: process.env.CHROME_BIN },
  },
  webServer: {
    command: "npm start -- -H 127.0.0.1 -p 3123",
    url: "http://127.0.0.1:3123",
    reuseExistingServer: true,
  },
});
