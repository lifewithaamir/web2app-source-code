import assert from "node:assert/strict";
import test from "node:test";

import { validateStorageConfiguration } from "../src/lib/storage.ts";

const storageVariables = [
  "FILE_STORAGE_DRIVER",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
];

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
      /S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY are not configured/,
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
