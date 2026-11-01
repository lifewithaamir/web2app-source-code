import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { randomUUID } from "node:crypto";

import {
  validateStorageConfiguration,
  writeStoredImage,
} from "../src/lib/storage.ts";
import { isAppDownloadUnlocked } from "../src/lib/download-policy.ts";

const storageVariables = [
  "FILE_STORAGE_DRIVER",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_ENDPOINT",
  "S3_REGION",
  "R2_BUCKET_NAME",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_ENDPOINT",
  "R2_REGION",
];

test("global free-download policy unlocks requests unless the fee gate is enabled", () => {
  assert.equal(isAppDownloadUnlocked(false, false), true);
  assert.equal(isAppDownloadUnlocked(false, true), false);
  assert.equal(isAppDownloadUnlocked(true, true), true);
  assert.equal(isAppDownloadUnlocked(true, false), true);
});

function withStorageVariables(values, callback) {
  const previous = new Map(
    storageVariables.map((name) => [name, process.env[name]]),
  );
  for (const name of storageVariables) {
    if (values[name] === undefined) delete process.env[name];
    else process.env[name] = values[name];
  }
  try {
    callback();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

test("storage mode must be explicitly configured", () => {
  withStorageVariables({}, () => {
    assert.throws(
      () => validateStorageConfiguration(),
      /FILE_STORAGE_DRIVER is required/,
    );
  });
});

test("S3 startup validation names missing bucket and credentials", () => {
  withStorageVariables({ FILE_STORAGE_DRIVER: "s3" }, () => {
    assert.throws(
      () => validateStorageConfiguration(),
      /R2_\* or S3_\* bucket and credential variables are not configured/,
    );
  });
});

test("local storage and fully configured S3 storage pass startup validation", () => {
  withStorageVariables({ FILE_STORAGE_DRIVER: "local" }, () => {
    assert.doesNotThrow(() => validateStorageConfiguration());
  });
  withStorageVariables(
    {
      FILE_STORAGE_DRIVER: "s3",
      S3_BUCKET: "test-bucket",
      S3_ACCESS_KEY_ID: "test-access-key",
      S3_SECRET_ACCESS_KEY: "test-secret-key",
    },
    () => assert.doesNotThrow(() => validateStorageConfiguration()),
  );
});

test("stores browser-uploaded images on the API host and rejects invalid image bytes", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "web2app-upload-test-"));
  const previousDriver = process.env.FILE_STORAGE_DRIVER;
  const previousDirectory = process.env.FILE_STORAGE_LOCAL_DIR;
  const image = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
  const objectKey = `${randomUUID()}.png`;

  process.env.FILE_STORAGE_DRIVER = "local";
  process.env.FILE_STORAGE_LOCAL_DIR = directory;
  try {
    await writeStoredImage(objectKey, "image/png", image);
    assert.deepEqual(
      await readFile(path.join(directory, objectKey)),
      image,
      "the API storage helper should persist the validated image",
    );
    await assert.rejects(
      writeStoredImage(`${randomUUID()}.png`, "image/png", Buffer.from("not an image")),
      /content does not match/,
    );
  } finally {
    if (previousDriver === undefined) delete process.env.FILE_STORAGE_DRIVER;
    else process.env.FILE_STORAGE_DRIVER = previousDriver;
    if (previousDirectory === undefined) delete process.env.FILE_STORAGE_LOCAL_DIR;
    else process.env.FILE_STORAGE_LOCAL_DIR = previousDirectory;
    await rm(directory, { recursive: true, force: true });
  }
});
