import assert from "node:assert/strict";
import { test } from "node:test";

process.env.FILE_STORAGE_DRIVER = "s3";
process.env.S3_BUCKET = "webtoapp-test";
process.env.S3_ACCESS_KEY_ID = "test-access-key";
process.env.S3_SECRET_ACCESS_KEY = "test-secret-key";
process.env.S3_ENDPOINT = "https://account-id.r2.cloudflarestorage.com";
delete process.env.S3_REGION;
delete process.env.R2_BUCKET_NAME;
delete process.env.R2_ACCESS_KEY_ID;
delete process.env.R2_SECRET_ACCESS_KEY;
delete process.env.R2_ENDPOINT;
delete process.env.R2_REGION;

const { createUploadUrl } = await import("../dist/storage.mjs");

test("Cloudflare R2 signed upload URLs use the required auto region", async () => {
  const signedUrl = await createUploadUrl({
    objectKey: "3aa621ea-1727-4686-9290-816e3db7ded5.apk",
    contentType: "application/vnd.android.package-archive",
    token: "test-upload-token",
  });
  const credentialScope = new URL(signedUrl).searchParams
    .get("X-Amz-Credential")
    ?.split("/");

  assert.equal(new URL(signedUrl).hostname, "webtoapp-test.account-id.r2.cloudflarestorage.com");
  assert.equal(credentialScope?.[2], "auto");
});

test("storage accepts the R2_* environment variable names", async () => {
  delete process.env.S3_BUCKET;
  delete process.env.S3_ACCESS_KEY_ID;
  delete process.env.S3_SECRET_ACCESS_KEY;
  delete process.env.S3_ENDPOINT;
  process.env.R2_BUCKET_NAME = "webtoapp-test";
  process.env.R2_ACCESS_KEY_ID = "test-r2-access-key";
  process.env.R2_SECRET_ACCESS_KEY = "test-r2-secret-key";
  process.env.R2_ENDPOINT = "https://r2-test-account.r2.cloudflarestorage.com";

  const signedUrl = await createUploadUrl({
    objectKey: "f4a23777-1da8-4af6-93c5-7cc3eaa50f0e.apk",
    contentType: "application/vnd.android.package-archive",
    token: "test-r2-upload-token",
  });
  const credentialScope = new URL(signedUrl).searchParams
    .get("X-Amz-Credential")
    ?.split("/");

  assert.equal(
    new URL(signedUrl).hostname,
    "webtoapp-test.r2-test-account.r2.cloudflarestorage.com",
  );
  assert.equal(credentialScope?.[2], "auto");

  const imageUploadUrl = await createUploadUrl({
    objectKey: "f4a23777-1da8-4af6-93c5-7cc3eaa50f0e.png",
    contentType: "image/png",
    token: "test-r2-upload-token",
  });
  assert.equal(
    imageUploadUrl,
    "/api/uploads/proxy?token=test-r2-upload-token",
  );
});
