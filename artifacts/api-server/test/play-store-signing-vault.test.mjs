import assert from "node:assert/strict";
import { test } from "node:test";

const vault = await import("../dist/play-store-signing-vault.mjs");
const testKey = "a".repeat(64);

test("signing-vault bundles are encrypted, authenticated, and recoverable", () => {
  const previous = process.env.PLAY_STORE_SIGNING_VAULT_KEY;
  process.env.PLAY_STORE_SIGNING_VAULT_KEY = testKey;
  try {
    const original = Buffer.from("test-only-signing-key-and-credentials");
    const encrypted = vault.encryptSigningVaultBundle(original);
    assert.notDeepEqual(encrypted, original);
    assert.deepEqual(vault.decryptSigningVaultBundle(encrypted), original);

    const tampered = Buffer.from(encrypted);
    tampered[tampered.length - 1] ^= 0xff;
    assert.throws(() => vault.decryptSigningVaultBundle(tampered));
  } finally {
    if (previous === undefined) delete process.env.PLAY_STORE_SIGNING_VAULT_KEY;
    else process.env.PLAY_STORE_SIGNING_VAULT_KEY = previous;
  }
});

test("signing-source preflight recognizes ZIP bundles without accepting arbitrary bytes", () => {
  assert.equal(vault.isSigningBundleZip(Buffer.from("PK\u0003\u0004bundle")), true);
  assert.equal(vault.isSigningBundleZip(Buffer.from("not a ZIP")), false);
  assert.equal(vault.isSigningBundleZip(Buffer.alloc(0)), false);
});

test("signing-vault encryption fails closed when its dedicated key is absent or malformed", () => {
  const previous = process.env.PLAY_STORE_SIGNING_VAULT_KEY;
  try {
    delete process.env.PLAY_STORE_SIGNING_VAULT_KEY;
    assert.throws(
      () => vault.encryptSigningVaultBundle(Buffer.from("test")),
      /PLAY_STORE_SIGNING_VAULT_KEY/,
    );
    process.env.PLAY_STORE_SIGNING_VAULT_KEY = "not-a-key";
    assert.throws(
      () => vault.signingVaultPinHash("123456"),
      /PLAY_STORE_SIGNING_VAULT_KEY/,
    );
  } finally {
    if (previous === undefined) delete process.env.PLAY_STORE_SIGNING_VAULT_KEY;
    else process.env.PLAY_STORE_SIGNING_VAULT_KEY = previous;
  }
});

test("request PIN registry hashes are keyed and preserve mixed-case PINs", () => {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "request-pin-test-session-secret-long-enough";
  try {
    assert.match(vault.requestPinHash("123456"), /^[a-f0-9]{64}$/);
    assert.notEqual(vault.requestPinHash("aB12cD"), vault.requestPinHash("AB12CD"));
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("Play Store versions compare numerically and advance patch then minor", () => {
  assert.equal(vault.compareVersionNames("1.10.0", "1.9.9"), 1);
  assert.equal(vault.compareVersionNames("1.2.3", "1.2.3"), 0);
  assert.equal(vault.compareVersionNames("bad", "1.0.0"), null);
  assert.equal(vault.nextPatchVersion("1.2.3"), "1.2.4");
  assert.equal(vault.nextPatchVersion("1.2.999999"), "1.3.0");
});
