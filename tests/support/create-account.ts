import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";

export async function createTestAccount(page: Page) {
  await page.getByLabel("Email").fill(`${randomUUID()}@example.test`);
  await page.locator("#password").fill(randomUUID());
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.getByPlaceholder("First name or creator name").waitFor();
}
