import assert from "node:assert/strict";
import test from "node:test";
import { parseProjectCredentials } from "../src/features/projects/project-credentials.ts";

const serviceAccount = {
  type: "service_account",
  project_id: "twinkle-test",
  client_email: "runtime@example.test",
  private_key: "fake test value",
};

test("accepts a hosted service account for the configured Firebase project", () => {
  assert.deepEqual(parseProjectCredentials(JSON.stringify(serviceAccount), "twinkle-test"), {
    projectId: "twinkle-test",
    clientEmail: serviceAccount.client_email,
    privateKey: serviceAccount.private_key,
  });
});

test("rejects malformed, incomplete and cross-project credentials", () => {
  assert.throws(() => parseProjectCredentials("{", "twinkle-test"), /valid JSON/);
  assert.throws(() => parseProjectCredentials("{}", "twinkle-test"), /configured project/);
  assert.throws(
    () => parseProjectCredentials(JSON.stringify(serviceAccount), "a-different-project"),
    /configured project/,
  );
});
