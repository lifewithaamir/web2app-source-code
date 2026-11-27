import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SESSION_SECRET = "unit-test-session-secret-with-at-least-32-characters";

const {
  createTotpProvisioningUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  matchingTotpCounter,
} = await import("../dist/admin-totp.mjs");

test("verifies RFC 6238 six-digit TOTP values and adjacent clock windows", () => {
  const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(matchingTotpCounter(rfcSecret, "287082", 59_000), 1);
  assert.equal(matchingTotpCounter(rfcSecret, "287082", 60_000), 1);
  assert.equal(matchingTotpCounter(rfcSecret, "000000", 59_000), null);
  assert.equal(matchingTotpCounter(rfcSecret, "28708", 59_000), null);
});

test("creates an authenticator-compatible provisioning URI and random secret", () => {
  const secret = generateTotpSecret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  const uri = new URL(createTotpProvisioningUri(secret, "admin"));
  assert.equal(uri.protocol, "otpauth:");
  assert.equal(uri.searchParams.get("secret"), secret);
  assert.equal(uri.searchParams.get("issuer"), "WebToApp Cloud");
  assert.equal(uri.searchParams.get("digits"), "6");
  assert.equal(uri.searchParams.get("period"), "30");
});

test("encrypts authenticator secrets and rejects tampered ciphertext", () => {
  const encrypted = encryptTotpSecret("private-base32-secret");
  assert.notEqual(encrypted, "private-base32-secret");
  assert.equal(decryptTotpSecret(encrypted), "private-base32-secret");
  const parts = encrypted.split(".");
  const ciphertext = Buffer.from(parts[3], "base64");
  ciphertext[0] ^= 0x01;
  parts[3] = ciphertext.toString("base64");
  assert.throws(() => decryptTotpSecret(parts.join(".")));
});

test("generates unique single-use recovery codes with normalized hashes", () => {
  const codes = generateRecoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  assert.ok(codes.every((code) => /^[A-F0-9]{4}(-[A-F0-9]{4}){3}$/.test(code)));
  assert.equal(hashRecoveryCode(codes[0]), hashRecoveryCode(codes[0].replaceAll("-", "")));
  assert.equal(hashRecoveryCode("not-a-recovery-code"), "");
});
