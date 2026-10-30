import assert from "node:assert/strict";
import { test } from "node:test";

process.env.FILE_STORAGE_DRIVER = "s3";
process.env.S3_BUCKET = "webtoapp-test";
process.env.S3_ACCESS_KEY_ID = "test-access-key";
process.env.S3_SECRET_ACCESS_KEY = "test-secret-key";
process.env.S3_ENDPOINT = "https://account-id.r2.cloudflarestorage.com";
delete process.env.S3_REGION;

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
