import { expect, test } from "@playwright/test";

test("dashboard renders an accessible skeleton before session hydration", async ({ request }) => {
  const response = await request.get("/dashboard");
  expect(response.ok()).toBeTruthy();
  const html = await response.text();
  expect(html).toContain('aria-label="Loading Twinkle"');
  expect(html).toContain("motion-reduce:animate-none");
  expect(html).not.toContain("Opening Twinkle");
});
