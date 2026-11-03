export type SigningKeyCredentials = {
  alias: string;
  keystorePassword: string;
  keyPassword: string;
};

type ZipEntry = {
  path: string;
  data: Uint8Array;
};

const encoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries: ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  let centralSize = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const checksum = crc32(entry.data);
    const local = new Uint8Array(30 + name.length + entry.data.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 0x21, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, entry.data.length, true);
    localView.setUint32(22, entry.data.length, true);
    localView.setUint16(26, name.length, true);
    localView.setUint16(28, 0, true);
    local.set(name, 30);
    local.set(entry.data, 30 + name.length);
    localParts.push(local);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0x21, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, entry.data.length, true);
    centralView.setUint32(24, entry.data.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, localOffset, true);
    central.set(name, 46);
    centralParts.push(central);

    localOffset += local.length;
    centralSize += central.length;
  }

  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, localOffset, true);
  endView.setUint16(20, 0, true);

  const result = new Uint8Array(localOffset + centralSize + end.length);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, end]) {
    result.set(part, cursor);
    cursor += part.length;
  }
  return result;
}

function packageSegment(value: string, fallback: string): string {
  const segment = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 40);
  if (!segment) return fallback;
  return /^[a-z]/.test(segment) ? segment : `app${segment}`.slice(0, 40);
}

export function suggestPlayStorePackageName(appName: string, websiteUrl: string): string {
  let hostname = "";
  try {
    hostname = new URL(websiteUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    hostname = "";
  }
  if (
    packageSegment(appName, "app") === "webtoappcloud" &&
    (hostname === "webtoappcloud.com" || hostname.endsWith(".webtoappcloud.com"))
  ) {
    return "com.webtoappcloud.app";
  }
  const domainSegment = packageSegment(hostname.split(".")[0] ?? "", "webapp");
  const appSegment = packageSegment(appName, "app");
  return `com.${domainSegment}.${appSegment}`;
}

export async function createPlayStoreSigningBundle(
  keyFile: File,
  credentials: SigningKeyCredentials,
): Promise<Blob> {
  const extension = keyFile.name.toLowerCase().split(".").pop();
  if (extension !== "p12" && extension !== "pfx") {
    throw new Error("Choose a PKCS#12 signing key file ending in .p12 or .pfx.");
  }
  if (!keyFile.size || keyFile.size > 10 * 1024 * 1024) {
    throw new Error("The signing key file must be smaller than 10 MB.");
  }
  const alias = credentials.alias.trim();
  if (!alias || !credentials.keystorePassword || !credentials.keyPassword) {
    throw new Error("Enter the signing key alias, keystore password, and key password.");
  }
  if ([alias, credentials.keystorePassword, credentials.keyPassword].some((value) => /[\r\n]/.test(value))) {
    throw new Error("Signing key fields cannot contain line breaks.");
  }

  const keyBytes = new Uint8Array(await keyFile.arrayBuffer());
  const credentialFile = encoder.encode(
    [
      "CONFIDENTIAL — keep this file and the matching upload-key.p12 private.",
      "",
      `Key alias: ${alias}`,
      `Keystore password: ${credentials.keystorePassword}`,
      `Key password: ${credentials.keyPassword}`,
      "",
    ].join("\n"),
  );
  const archive = makeZip([
    { path: "signing/upload-key.p12", data: keyBytes },
    { path: "signing/UPLOAD-KEY-CREDENTIALS.txt", data: credentialFile },
  ]);
  return new Blob(
    [new Uint8Array(archive).buffer as ArrayBuffer],
    { type: "application/zip" },
  );
}
