import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { decryptOutputRange, encryptedRange, encryptOutput, outputChunkSize } from "../src/features/editor/output-encryption.ts";

test("encrypted output authenticates and restores a range across chunk boundaries", () => {
  const file = randomBytes(outputChunkSize * 2 + 177);
  const secret = randomBytes(32);
  const encrypted = encryptOutput(file, secret);
  const start = outputChunkSize - 10;
  const end = file.length - 5;
  const { from, to } = encryptedRange(file.length, start, end);
  const bytes = encrypted.subarray(from, to + 1);
  assert.deepEqual(Buffer.from(decryptOutputRange(bytes, secret, file.length, start, end)), file.subarray(start, end + 1));
  assert.throws(() => decryptOutputRange(bytes, randomBytes(32), file.length, start, end));
  assert.throws(() => decryptOutputRange(bytes.subarray(1), secret, file.length, start, end));
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => decryptOutputRange(bytes, secret, file.length, start, end));
});
