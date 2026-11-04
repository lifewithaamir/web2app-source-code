import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";

const ENVELOPE_MAGIC = Buffer.from("W2A-SIGNING-VAULT-V1\n", "utf8");

function vaultKey(): Buffer {
  const value = process.env.PLAY_STORE_SIGNING_VAULT_KEY;
  if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) {
    throw new Error(
      "PLAY_STORE_SIGNING_VAULT_KEY must be configured as a 64-character hexadecimal secret.",
    );
  }
  return Buffer.from(value, "hex");
}

export function requestPinHash(pin: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be configured with at least 32 characters.");
  }
  return createHmac("sha256", secret)
    .update(`webtoappcloud:request-pin-registry:v1:${pin.trim()}`)
    .digest("hex");
}

export function signingVaultPinHash(pin: string): string {
  return createHmac("sha256", vaultKey())
    .update(`webtoappcloud:signing-vault-pin:v1:${pin.trim()}`)
    .digest("hex");
}

export function encryptSigningVaultBundle(plainText: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", vaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText), cipher.final()]);
  return Buffer.concat([
    ENVELOPE_MAGIC,
    iv,
    cipher.getAuthTag(),
    encrypted,
  ]);
}

export function decryptSigningVaultBundle(envelope: Buffer): Buffer {
  if (
    envelope.length <= ENVELOPE_MAGIC.length + 12 + 16 ||
    !envelope.subarray(0, ENVELOPE_MAGIC.length).equals(ENVELOPE_MAGIC)
  ) {
    throw new Error("The signing-key vault object has an invalid encrypted format.");
  }
  const key = vaultKey();
  const ivStart = ENVELOPE_MAGIC.length;
  const tagStart = ivStart + 12;
  const bodyStart = tagStart + 16;
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    envelope.subarray(ivStart, tagStart),
  );
  decipher.setAuthTag(envelope.subarray(tagStart, bodyStart));
  return Buffer.concat([
    decipher.update(envelope.subarray(bodyStart)),
    decipher.final(),
  ]);
}

export function isSigningBundleZip(bytes: Buffer): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

export function normalizeCertificateSha256(value: string): string | null {
  const normalized = value.replace(/:/g, "").toLowerCase();
  return /^[a-f0-9]{64}$/.test(normalized) ? normalized : null;
}

export function compareVersionNames(left: string, right: string): number | null {
  const parse = (value: string): number[] | null => {
    if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(value)) return null;
    const parts = value.split(".").map(Number);
    return parts.every(Number.isSafeInteger) ? parts : null;
  };
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return null;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

export function nextPatchVersion(version: string | null | undefined): string {
  const valid =
    typeof version === "string" && compareVersionNames(version, "0.0.0") !== null;
  if (!valid || !version) return "1.0.0";
  const [major, minor, patch] = version.split(".").map(Number);
  if (patch < 999999) return `${major}.${minor}.${patch + 1}`;
  if (minor < 999999) return `${major}.${minor + 1}.0`;
  if (major < 999999) return `${major + 1}.0.0`;
  return "1.0.0";
}

export function reserveNextVersionCodeArgs(hasPreviousPackage: boolean): {
  initialVersionCode: number;
} {
  return { initialVersionCode: hasPreviousPackage ? 2 : 1 };
}
