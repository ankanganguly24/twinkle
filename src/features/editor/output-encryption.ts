import { createCipheriv, createDecipheriv } from "node:crypto";

export const outputChunkSize = 1024 ** 2;
const tagSize = 16;

function nonce(index: number) {
  const iv = Buffer.alloc(12);
  iv.writeUInt32BE(index, 8);
  return iv;
}

export function encryptOutput(file: Buffer, secret: Buffer) {
  const encrypted = Buffer.allocUnsafe(file.length + tagSize * Math.ceil(file.length / outputChunkSize));
  for (let offset = 0, index = 0; offset < file.length; offset += outputChunkSize, index++) {
    const cipher = createCipheriv("aes-256-gcm", secret, nonce(index));
    const data = Buffer.concat([cipher.update(file.subarray(offset, offset + outputChunkSize)), cipher.final(), cipher.getAuthTag()]);
    data.copy(encrypted, index * (outputChunkSize + tagSize));
  }
  return encrypted;
}

export function encryptedRange(size: number, start: number, end: number) {
  const first = Math.floor(start / outputChunkSize);
  const last = Math.floor(end / outputChunkSize);
  return {
    first, last,
    from: first * (outputChunkSize + tagSize),
    to: Math.min(size, (last + 1) * outputChunkSize) + (last + 1) * tagSize - 1,
  };
}

export function decryptOutputRange(encrypted: Buffer, secret: Buffer, size: number, start: number, end: number) {
  const { first, last, from, to } = encryptedRange(size, start, end);
  if (encrypted.length !== to - from + 1) throw new Error("Incomplete encrypted output.");
  const chunks = [];
  for (let index = first; index <= last; index++) {
    const offset = (index - first) * (outputChunkSize + tagSize);
    const length = Math.min(outputChunkSize, size - index * outputChunkSize);
    const decipher = createDecipheriv("aes-256-gcm", secret, nonce(index));
    decipher.setAuthTag(encrypted.subarray(offset + length, offset + length + tagSize));
    chunks.push(decipher.update(encrypted.subarray(offset, offset + length)), decipher.final());
  }
  return new Uint8Array(Buffer.concat(chunks).subarray(start - first * outputChunkSize, end - first * outputChunkSize + 1));
}
