import { createReadStream } from "node:fs";
import { open, stat, unlink } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getPoolConnectionOptions } from "../../../lib/db/src/connection-config.ts";

const { Pool } = createRequire(
  new URL("../../../lib/db/package.json", import.meta.url),
)("pg");

const OBJECT_KEY_PATTERN = /^[a-f0-9-]{36}\.(png|jpg|webp|apk|zip)$/;
const SIGNING_VAULT_MAGIC = Buffer.from("W2A-SIGNING-VAULT-V1\n", "utf8");
const MIME_BY_EXTENSION = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".apk": "application/vnd.android.package-archive",
  ".zip": "application/zip",
};

function fail(message) {
  console.error(`[storage-migration] ${message}`);
  process.exitCode = 1;
}

function isMissingObject(error) {
  return (
    error?.name === "NotFound" ||
    error?.name === "NoSuchKey" ||
    error?.$metadata?.httpStatusCode === 404
  );
}

function detectSignature(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return "application/zip";
  }
  if (bytes.subarray(0, SIGNING_VAULT_MAGIC.length).equals(SIGNING_VAULT_MAGIC)) {
    return "application/octet-stream";
  }
  return null;
}

function assertSignature(objectKey, contentType, signature) {
  if (!signature) throw new Error("file signature is not recognized");
  const expected = contentType === "application/vnd.android.package-archive"
    ? "application/zip"
    : contentType;
  if (signature !== expected && signature !== "application/octet-stream") {
    throw new Error(`file signature ${signature} does not match ${contentType}`);
  }
  if (!OBJECT_KEY_PATTERN.test(objectKey)) {
    throw new Error("object key is not a supported UUID-based storage key");
  }
}

async function readPrefix(filePath, length = 64) {
  const file = await open(filePath, "r");
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await file.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

function getObjectStorage() {
  const bucket = process.env.R2_BUCKET_NAME || process.env.S3_BUCKET;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY;
  const endpoint = process.env.R2_ENDPOINT || process.env.S3_ENDPOINT || undefined;
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("Configure an S3-compatible bucket and credentials before running the migration.");
  }
  const isCloudflareR2 = endpoint
    ? new URL(endpoint).hostname.endsWith(".r2.cloudflarestorage.com")
    : false;
  return {
    bucket,
    client: new S3Client({
      region: isCloudflareR2 ? "auto" : process.env.R2_REGION || process.env.S3_REGION || "us-east-1",
      endpoint,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

async function referencedObjects(pool) {
  const result = await pool.query(
    `SELECT object_key AS "objectKey", MAX(content_type) AS "contentType"
       FROM (
         SELECT logo_object_key AS object_key, NULL::text AS content_type FROM web2app_app_requests
         UNION ALL SELECT apk_object_key, NULL::text FROM web2app_app_requests
         UNION ALL SELECT build_upload_object_key, NULL::text FROM web2app_app_requests
         UNION ALL SELECT play_store_package_object_key, NULL::text FROM web2app_app_requests
         UNION ALL SELECT play_store_previous_package_object_key, NULL::text FROM web2app_app_requests
         UNION ALL SELECT play_store_signing_source_object_key, NULL::text FROM web2app_app_requests
         UNION ALL SELECT object_key, NULL::text FROM web2app_play_store_signing_vault
         UNION ALL SELECT qr_object_key, NULL::text FROM web2app_payment_methods
         UNION ALL SELECT object_key, content_type FROM web2app_upload_tickets
       ) AS referenced_objects
      WHERE object_key IS NOT NULL
      GROUP BY object_key
      ORDER BY object_key`,
  );
  return result.rows;
}

async function verifyS3Prefix(client, bucket, objectKey, sourceSize, sourcePrefix) {
  const metadata = await client.send(
    new HeadObjectCommand({ Bucket: bucket, Key: objectKey }),
  );
  if (metadata.ContentLength !== sourceSize) {
    throw new Error(`copied size mismatch (local ${sourceSize}, remote ${metadata.ContentLength ?? "unknown"})`);
  }
  const stored = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: objectKey, Range: "bytes=0-63" }),
  );
  if (!stored.Body) throw new Error("copied object returned no verification bytes");
  const storedPrefix = Buffer.from(await stored.Body.transformToByteArray());
  if (!storedPrefix.equals(sourcePrefix)) {
    throw new Error("copied object signature does not match the local source");
  }
}

async function main() {
  if (process.argv.includes("--help")) {
    console.log(
      "Usage: FILE_STORAGE_DRIVER=local node artifacts/api-server/scripts/migrate-local-storage-to-s3.mjs [--apply] [--delete-source]\n" +
        "Default mode only validates local files. --apply copies and verifies objects in S3. " +
        "--delete-source removes each local copy only after verification.",
    );
    return;
  }
  if (process.env.FILE_STORAGE_DRIVER !== "local") {
    throw new Error("Set FILE_STORAGE_DRIVER=local so the migration reads from the current local volume.");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  const apply = process.argv.includes("--apply");
  const deleteSource = process.argv.includes("--delete-source");
  if (deleteSource && !apply) {
    throw new Error("--delete-source can only be used together with --apply.");
  }

  const localRoot = path.resolve(process.env.FILE_STORAGE_LOCAL_DIR ?? "var/web2app-objects");
  const { bucket, client } = getObjectStorage();
  const pool = new Pool({
    ...getPoolConnectionOptions(),
    max: 2,
    connectionTimeoutMillis: 5_000,
    application_name: "webtoappcloud-storage-migration",
  });

  let migrated = 0;
  let alreadyPresent = 0;
  let errors = 0;
  try {
    const objects = await referencedObjects(pool);
    console.log(
      `[storage-migration] ${objects.length} referenced objects found. Mode: ${apply ? "copy" : "dry run"}; source deletion: ${deleteSource ? "enabled" : "disabled"}.`,
    );

    for (const { objectKey, contentType: recordedContentType } of objects) {
      if (!OBJECT_KEY_PATTERN.test(objectKey)) {
        errors += 1;
        console.error(`[storage-migration] Refusing unsupported object key: ${objectKey}`);
        continue;
      }
      const sourcePath = path.join(localRoot, objectKey);
      let info;
      try {
        info = await stat(sourcePath);
      } catch (error) {
        if (error?.code !== "ENOENT") {
          errors += 1;
          console.error(`[storage-migration] Could not read ${objectKey}: ${error.message}`);
          continue;
        }
        try {
          const remote = await client.send(
            new HeadObjectCommand({ Bucket: bucket, Key: objectKey }),
          );
          if (!remote.ContentLength) throw new Error("existing S3 object is empty");
          const stored = await client.send(
            new GetObjectCommand({ Bucket: bucket, Key: objectKey, Range: "bytes=0-63" }),
          );
          if (!stored.Body) throw new Error("existing S3 object returned no verification bytes");
          const prefix = Buffer.from(await stored.Body.transformToByteArray());
          if (!detectSignature(prefix)) throw new Error("existing S3 object signature is not recognized");
          alreadyPresent += 1;
          console.log(`[storage-migration] Already present and checked: ${objectKey} (${remote.ContentLength} bytes)`);
        } catch (remoteError) {
          errors += 1;
          console.error(
            `[storage-migration] Local source is missing and S3 could not verify ${objectKey}: ${remoteError.message}`,
          );
        }
        continue;
      }
      if (!info.isFile() || info.size <= 0) {
        errors += 1;
        console.error(`[storage-migration] Refusing empty or non-file source: ${objectKey}`);
        continue;
      }

      const sourcePrefix = await readPrefix(sourcePath);
      const detectedType = detectSignature(sourcePrefix);
      const contentType = recordedContentType || MIME_BY_EXTENSION[path.extname(objectKey)];
      try {
        assertSignature(objectKey, contentType, detectedType);
      } catch (error) {
        errors += 1;
        console.error(`[storage-migration] Refusing ${objectKey}: ${error.message}`);
        continue;
      }

      if (!apply) {
        console.log(`[storage-migration] Ready to copy: ${objectKey} (${info.size} bytes, ${contentType})`);
        continue;
      }

      try {
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: objectKey,
            Body: createReadStream(sourcePath),
            ContentLength: info.size,
            ContentType: contentType,
          }),
        );
        await verifyS3Prefix(client, bucket, objectKey, info.size, sourcePrefix);
        if (deleteSource) await unlink(sourcePath);
        migrated += 1;
        console.log(`[storage-migration] Copied and verified: ${objectKey} (${info.size} bytes)`);
      } catch (error) {
        errors += 1;
        console.error(`[storage-migration] Copy failed for ${objectKey}: ${error.message}`);
      }
    }
  } finally {
    await pool.end();
    client.destroy();
  }

  console.log(
    `[storage-migration] Summary: ${migrated} copied, ${alreadyPresent} already present, ${errors} errors.`,
  );
  if (errors) process.exitCode = 1;
  if (!apply) {
    console.log("[storage-migration] Dry run only. Use --apply to copy; add --delete-source only after confirming backups.");
  }
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
