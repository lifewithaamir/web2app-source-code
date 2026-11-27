import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

export type UploadPurpose =
  | "app_logo"
  | "payment_qr"
  | "apk_build"
  | "play_store_package"
  | "play_store_source"
  | "play_store_vault";
export type UploadMime =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "application/vnd.android.package-archive"
  | "application/zip";

export class StorageUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StorageUnavailableError";
  }
}

function isMissingStoredObjectError(error: unknown): boolean {
  const failure = error as {
    code?: unknown;
    name?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  return (
    failure?.code === "ENOENT" ||
    failure?.code === "NoSuchKey" ||
    failure?.name === "NoSuchKey" ||
    failure?.name === "NotFound" ||
    failure?.$metadata?.httpStatusCode === 404
  );
}

function storageUnavailable(message: string, error: unknown): StorageUnavailableError {
  if (error instanceof StorageUnavailableError) return error;
  return new StorageUnavailableError(message, {
    cause: error instanceof Error ? error : new Error(String(error)),
  });
}

const mimeExtensions: Record<UploadMime, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "application/vnd.android.package-archive": ".apk",
  "application/zip": ".zip",
};

function storageDriver(): "local" | "s3" {
  const driver = process.env.FILE_STORAGE_DRIVER;
  if (!driver) {
    throw new Error(
      "FILE_STORAGE_DRIVER is required. Set it to 'local' for a persistent local volume or 's3' for S3-compatible object storage.",
    );
  }
  if (driver !== "local" && driver !== "s3") {
    throw new Error("FILE_STORAGE_DRIVER must be either 'local' or 's3'.");
  }
  return driver;
}

function localStorageRoot(): string {
  return path.resolve(process.env.FILE_STORAGE_LOCAL_DIR ?? "var/web2app-objects");
}

function getS3Settings() {
  const bucket = process.env.R2_BUCKET_NAME || process.env.S3_BUCKET;
  const accessKeyId =
    process.env.R2_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey =
    process.env.R2_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY;
  const endpoint = process.env.R2_ENDPOINT || process.env.S3_ENDPOINT || undefined;
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "S3-compatible storage is selected but the R2_* or S3_* bucket and credential variables are not configured.",
    );
  }
  const isCloudflareR2 = endpoint
    ? new URL(endpoint).hostname.endsWith(".r2.cloudflarestorage.com")
    : false;
  return {
    bucket,
    client: new S3Client({
      region: isCloudflareR2
        ? "auto"
        : process.env.R2_REGION || process.env.S3_REGION || "us-east-1",
      endpoint,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

export function validateStorageConfiguration(): void {
  if (storageDriver() === "s3") {
    getS3Settings();
  }
}

export async function verifyObjectStorageOperations(): Promise<boolean> {
  if (storageDriver() === "local") return false;

  const { bucket, client } = getS3Settings();
  const objectKey = `webtoapp-healthchecks/${randomUUID()}.txt`;
  const expectedBody = Buffer.from("webtoapp-storage-check");
  let uploaded = false;

  try {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: expectedBody,
        ContentType: "text/plain",
      }),
    );
    uploaded = true;

    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
    );
    const body = await object.Body?.transformToByteArray();
    if (!body || !Buffer.from(body).equals(expectedBody)) {
      throw new Error("Object storage returned unexpected test object contents.");
    }
    return true;
  } finally {
    if (uploaded) {
      await client.send(
        new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }),
      );
    }
  }
}

function localPath(objectKey: string): string {
  if (!isValidObjectKey(objectKey)) {
    throw new Error("Invalid object key.");
  }
  return path.join(localStorageRoot(), objectKey);
}

export function isValidObjectKey(objectKey: string): boolean {
  return /^[a-f0-9-]{36}\.(png|jpg|webp|apk|zip)$/.test(objectKey);
}

export function createObjectKey(contentType: UploadMime): string {
  return `${randomUUID()}${mimeExtensions[contentType]}`;
}

export async function createUploadUrl(args: {
  objectKey: string;
  contentType: UploadMime;
  token: string;
  purpose?: UploadPurpose;
}): Promise<string> {
  if (
    args.purpose === "play_store_source" ||
    args.purpose === "play_store_vault" ||
    args.contentType.startsWith("image/")
  ) {
    return `/api/uploads/proxy?token=${encodeURIComponent(args.token)}`;
  }
  if (storageDriver() === "local") {
    return `/api/uploads/local?token=${encodeURIComponent(args.token)}`;
  }
  const { bucket, client } = getS3Settings();
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: bucket,
      Key: args.objectKey,
      ContentType: args.contentType,
    }),
    {
      expiresIn:
      args.contentType === "application/vnd.android.package-archive" ||
      args.contentType === "application/zip"
          ? 2 * 60 * 60
          : 5 * 60,
    },
  );
}

export async function writeLocalUpload(
  objectKey: string,
  contentType: UploadMime,
  bytes: Buffer,
): Promise<void> {
  if (storageDriver() !== "local") {
    throw new Error("Direct local upload is unavailable with S3 storage.");
  }
  await mkdir(localStorageRoot(), { recursive: true });
  await writeFile(localPath(objectKey), bytes, { flag: "wx" });
    if (!matchesFileSignature(contentType, bytes)) {
    await unlink(localPath(objectKey));
    throw new Error("The uploaded file content does not match its declared type.");
  }
}

export async function writeStoredImage(
  objectKey: string,
  contentType: UploadMime,
  bytes: Buffer,
): Promise<void> {
  if (
    !isValidObjectKey(objectKey) ||
    !contentType.startsWith("image/") ||
    bytes.length === 0 ||
    !matchesFileSignature(contentType, bytes)
  ) {
    throw new Error("The uploaded image content does not match its declared type.");
  }

  if (storageDriver() === "local") {
    await mkdir(localStorageRoot(), { recursive: true });
    await writeFile(localPath(objectKey), bytes, { flag: "wx" });
    return;
  }

  const { bucket, client } = getS3Settings();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: bytes,
      ContentLength: bytes.length,
      ContentType: contentType,
    }),
  );
}

export async function writeStoredPlayStoreSigningSource(
  objectKey: string,
  bytes: Buffer,
): Promise<void> {
  if (
    !isValidObjectKey(objectKey) ||
    !objectKey.endsWith(".zip") ||
    !matchesFileSignature("application/zip", bytes)
  ) {
    throw new Error("The uploaded signing-key bundle is not a valid ZIP archive.");
  }

  if (storageDriver() === "local") {
    const file = localPath(objectKey);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes, { flag: "wx" });
    return;
  }

  const { bucket, client } = getS3Settings();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: bytes,
      ContentLength: bytes.length,
      ContentType: "application/zip",
    }),
  );
}

export async function writeLocalUploadStream(
  objectKey: string,
  contentType: UploadMime,
  input: NodeJS.ReadableStream,
  maxBytes: number,
): Promise<number> {
  if (storageDriver() !== "local") {
    throw new Error("Direct local upload is unavailable with S3 storage.");
  }
  await mkdir(localStorageRoot(), { recursive: true });
  const target = localPath(objectKey);
  const temp = `${target}.${randomUUID()}.tmp`;
  let totalBytes = 0;
  let signature = Buffer.alloc(0);
  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        callback(new Error("Upload exceeds its allowed size."));
        return;
      }
      if (signature.length < 16) {
        signature = Buffer.concat([signature, chunk.subarray(0, 16 - signature.length)]);
      }
      callback(null, chunk);
    },
  });
  try {
    await pipeline(input, limiter, createWriteStream(temp, { flags: "wx" }));
    if (totalBytes === 0 || !matchesFileSignature(contentType, signature)) {
      throw new Error("The uploaded file content does not match its declared type.");
    }
    await rename(temp, target);
    return totalBytes;
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
}

export async function verifyStoredObject(
  objectKey: string,
  expectedSize: number,
  allowSmaller = false,
): Promise<boolean> {
  if (!isValidObjectKey(objectKey)) return false;
  if (storageDriver() === "local") {
    try {
      const file = await stat(localPath(objectKey));
      return allowSmaller
        ? file.size > 0 && file.size <= expectedSize
        : file.size === expectedSize;
    } catch (error) {
      if (isMissingStoredObjectError(error)) return false;
      throw storageUnavailable("Could not check the stored file.", error);
    }
  }
  try {
    const { bucket, client } = getS3Settings();
    const result = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: objectKey }),
    );
    return allowSmaller
      ? Boolean(result.ContentLength && result.ContentLength <= expectedSize)
      : result.ContentLength === expectedSize;
  } catch (error) {
    if (isMissingStoredObjectError(error)) return false;
    throw storageUnavailable("Could not check the stored file.", error);
  }
}

export async function verifyStoredObjectSignature(
  objectKey: string,
  contentType: UploadMime,
): Promise<boolean> {
  if (!isValidObjectKey(objectKey)) return false;
  try {
    let bytes: Buffer;
    if (storageDriver() === "local") {
      const file = await open(localPath(objectKey), "r");
      try {
        const prefix = Buffer.alloc(16);
        const { bytesRead } = await file.read(prefix, 0, prefix.length, 0);
        bytes = prefix.subarray(0, bytesRead);
      } finally {
        await file.close();
      }
    } else {
      const { bucket, client } = getS3Settings();
      const result = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: objectKey,
          Range: "bytes=0-15",
        }),
      );
      if (!result.Body) return false;
      bytes = Buffer.from(await result.Body.transformToByteArray());
    }
    return matchesFileSignature(contentType, bytes);
  } catch (error) {
    if (isMissingStoredObjectError(error)) return false;
    throw storageUnavailable("Could not verify the stored file.", error);
  }
}

export async function getStoredObjectSize(objectKey: string): Promise<number | null> {
  if (!isValidObjectKey(objectKey)) return null;
  try {
    if (storageDriver() === "local") {
      const file = await stat(localPath(objectKey));
      return file.size;
    }
    const { bucket, client } = getS3Settings();
    const result = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: objectKey }),
    );
    return result.ContentLength ?? null;
  } catch (error) {
    if (isMissingStoredObjectError(error)) return null;
    throw storageUnavailable("Could not check the stored file size.", error);
  }
}

export type StoredObjectInfo = {
  key: string;
  sizeBytes: number;
  lastModified?: Date;
};

/**
 * Lists object metadata only; it never reads APK/image contents.
 * Production R2 buckets should be dedicated to this application so the
 * configured storage limit and pressure cleanup cover the same objects.
 */
export async function listStoredObjects(): Promise<StoredObjectInfo[]> {
  if (storageDriver() === "local") {
    let entries;
    try {
      entries = await readdir(localStorageRoot(), { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }

    const objects: StoredObjectInfo[] = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const info = await stat(path.join(localStorageRoot(), entry.name));
      objects.push({
        key: entry.name,
        sizeBytes: info.size,
        lastModified: info.mtime,
      });
    }
    return objects;
  }

  const { bucket, client } = getS3Settings();
  const objects: StoredObjectInfo[] = [];
  let continuationToken: string | undefined;
  do {
    const result = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );
    for (const item of result.Contents ?? []) {
      if (!item.Key || !Number.isSafeInteger(item.Size) || item.Size! < 0) continue;
      objects.push({
        key: item.Key,
        sizeBytes: item.Size!,
        lastModified: item.LastModified,
      });
    }
    continuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
    if (result.IsTruncated && !continuationToken) {
      throw new Error("Object storage returned a truncated listing without a continuation token.");
    }
  } while (continuationToken);
  return objects;
}

export async function storedObjectExists(objectKey: string): Promise<boolean> {
  if (!isValidObjectKey(objectKey)) return false;
  if (storageDriver() === "local") {
    try {
      const file = await stat(localPath(objectKey));
      return file.size > 0;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw error;
    }
  }

  const { bucket, client } = getS3Settings();
  try {
    const result = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: objectKey }),
    );
    return (result.ContentLength ?? 0) > 0;
  } catch (error) {
    const failure = error as {
      code?: unknown;
      name?: unknown;
      $metadata?: { httpStatusCode?: unknown };
    };
    if (
      failure.code === "NoSuchKey" ||
      failure.name === "NoSuchKey" ||
      failure.name === "NotFound" ||
      failure.$metadata?.httpStatusCode === 404
    ) {
      return false;
    }
    throw error;
  }
}

export async function readStoredObject(objectKey: string): Promise<{
  body: Readable;
  contentType: string;
  contentLength?: number;
}> {
  if (!isValidObjectKey(objectKey)) throw new Error("Invalid object key.");
  if (storageDriver() === "local") {
    const file = localPath(objectKey);
    let info;
    try {
      info = await stat(file);
    } catch (error) {
      if (isMissingStoredObjectError(error)) throw error;
      throw storageUnavailable("Could not open the stored file.", error);
    }
    const ext = path.extname(file);
    const contentType =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : ext === ".zip"
            ? "application/zip"
            : ext === ".apk"
              ? "application/vnd.android.package-archive"
              : "image/jpeg";
    return {
      body: createReadStream(file),
      contentType,
      contentLength: info.size,
    };
  }
  const { bucket, client } = getS3Settings();
  let result;
  try {
    result = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
    );
  } catch (error) {
    if (isMissingStoredObjectError(error)) throw error;
    throw storageUnavailable("Could not open the stored file.", error);
  }
  if (!result.Body) throw new Error("Stored object has no content.");
  return {
    body: result.Body as Readable,
    contentType: result.ContentType ?? "application/octet-stream",
    contentLength: result.ContentLength,
  };
}

export async function readStoredObjectBuffer(
  objectKey: string,
  maxBytes: number,
): Promise<Buffer> {
  const object = await readStoredObject(objectKey);
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of object.body) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += bytes.length;
      if (total > maxBytes) {
        object.body.destroy();
        throw new Error("Stored object exceeds its allowed size.");
      }
      chunks.push(bytes);
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Stored object exceeds its allowed size.") {
      throw error;
    }
    throw storageUnavailable("Could not read the stored file.", error);
  }
  if (!total) throw new Error("Stored object is empty.");
  return Buffer.concat(chunks, total);
}

export async function replaceStoredObject(
  objectKey: string,
  contentType: string,
  bytes: Buffer,
): Promise<void> {
  if (!isValidObjectKey(objectKey) || !bytes.length) {
    throw new Error("Invalid stored object replacement.");
  }
  if (storageDriver() === "local") {
    await mkdir(localStorageRoot(), { recursive: true });
    const target = localPath(objectKey);
    const temp = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temp, bytes, { flag: "wx" });
      await rename(temp, target);
    } catch (error) {
      await unlink(temp).catch(() => undefined);
      throw error;
    }
    return;
  }
  const { bucket, client } = getS3Settings();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: bytes,
      ContentType: contentType,
    }),
  );
}

export async function deleteStoredObject(objectKey: string): Promise<void> {
  if (!isValidObjectKey(objectKey)) return;
  if (storageDriver() === "local") {
    try {
      await unlink(localPath(objectKey));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return;
  }
  const { bucket, client } = getS3Settings();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}

export function isSupportedMime(contentType: string): contentType is UploadMime {
  return Object.hasOwn(mimeExtensions, contentType);
}

export function matchesFileSignature(contentType: UploadMime, bytes: Buffer): boolean {
  if (
    contentType === "application/vnd.android.package-archive" ||
    contentType === "application/zip"
  ) {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  }
  if (contentType === "image/png") {
    return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (contentType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  return (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  );
}
