import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { createServer as createHttpServer } from "node:http";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { build } from "esbuild";
import esbuildPluginPino from "esbuild-plugin-pino";

globalThis.require = createRequire(import.meta.url);

const requireDbDependency = createRequire(
  new URL("../../../lib/db/package.json", import.meta.url),
);
const { Pool } = requireDbDependency("pg");
const APK_MIME = "application/vnd.android.package-archive";
const APK_BYTES = Buffer.from([
  0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00,
]);
const TEST_SECRET = "integration-test-session-secret-long-enough";
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL?.trim();
const ADMIN_LOGIN_ID = "1234";
const ADMIN_DISPLAY_NAME = `integration-${randomUUID()}`;
const R2_ENV_KEYS = [
  "R2_BUCKET_NAME",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_ENDPOINT",
  "R2_REGION",
];
const originalR2Environment = new Map(
  R2_ENV_KEYS.map((key) => [key, process.env[key]]),
);
const tempDirectory = await mkdtemp(path.join(os.tmpdir(), "web2app-pin-test-"));
const s3Objects = new Map();
const unavailableS3Keys = new Set();
const pins = [];
const captchaIds = [];
const objectKeys = new Set();
const rateLimitKeys = new Set();
const adminSessionHashes = new Set();
const reviewFixtureHashes = new Set();
const clientIps = [];
let adminUsername;
let server;
let secondaryServer;
let s3Server;
let pool;
let apiOrigin;
let s3Origin;
let adminCookie;
let adminTotpScenariosTested = false;
let originalAdminTotpState;
let nextIp = 10;
let originalFetch;
let stopApkBuildQueueWorker;
let runApkBuildQueueOnce;

process.env.SESSION_SECRET = TEST_SECRET;
process.env.PUBLIC_BASE_URL = "http://127.0.0.1";
process.env.GITHUB_TOKEN = "integration-test-token";
process.env.GITHUB_REPOSITORY = "test-owner/test-repository";
process.env.ADMIN_LOGIN_ID = ADMIN_LOGIN_ID;
process.env.ADMIN_DISPLAY_NAME = ADMIN_DISPLAY_NAME;
process.env.TRUST_PROXY = "true";
process.env.COOKIE_SECURE = "false";
process.env.FILE_STORAGE_LOCAL_DIR = tempDirectory;

function keyedDigest(value) {
  return createHmac("sha256", TEST_SECRET).update(value).digest("hex");
}

function requestPinHash(pin) {
  return createHmac("sha256", TEST_SECRET)
    .update(`webtoappcloud:request-pin-registry:v1:${pin.trim()}`)
    .digest("hex");
}

function rememberAdminSession(response) {
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith("web2app_admin_session="));
  const token = cookie?.match(/^web2app_admin_session=([^;]+)/)?.[1];
  if (!token) return null;
  adminSessionHashes.add(createHash("sha256").update(decodeURIComponent(token)).digest("hex"));
  return cookie.split(";")[0];
}

function totpForCounter(secret, counter) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const key = [];
  for (const character of secret) {
    value = (value << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      key.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", Buffer.from(key))
    .update(counterBytes)
    .digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

function trackRateLimitKeys(ip, deviceFingerprint = null) {
  for (const prefix of ["captcha", "app-create", "app-create-daily", "app-access", "admin-login", "customer-review"]) {
    rateLimitKeys.add(keyedDigest(`${prefix}:${ip}`));
  }
  if (deviceFingerprint) {
    rateLimitKeys.add(
      keyedDigest(`app-create-daily-fingerprint:${deviceFingerprint}`),
    );
  }
  for (const purpose of ["app_logo", "payment_qr"]) {
    rateLimitKeys.add(keyedDigest(`upload:${ip}:${purpose}`));
  }
}

function trackRequestDeviceCookie(cookie) {
  const value = cookie?.match(/^web2app_request_device=([^;]+)/)?.[1];
  const id = value?.split(".")[0];
  if (id && /^[a-f0-9]{64}$/.test(id)) {
    rateLimitKeys.add(keyedDigest(`app-create-daily-device:${id}`));
  }
}

async function waitForPostDownloadExpiry(pin, expectedDownloadCount = 1) {
  const retentionMs = 2 * 60 * 60 * 1000;
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const result = await pool.query(
      `SELECT app.expires_at AS "appExpiresAt",
              session.expires_at AS "sessionExpiresAt",
              app.successful_download_count AS "downloadCount"
         FROM web2app_app_requests AS app
         JOIN web2app_app_sessions AS session ON session.app_request_id = app.id
        WHERE app.pin = $1
        LIMIT 1`,
      [pin],
    );
    if (result.rowCount) {
      const appExpiresAt = new Date(result.rows[0].appExpiresAt).getTime();
      const remainingMs = appExpiresAt - Date.now();
      if (
        Number(result.rows[0].downloadCount) >= expectedDownloadCount &&
        remainingMs > 0 &&
        remainingMs <= retentionMs + 30_000
      ) {
        return {
          appExpiresAt,
          sessionExpiresAt: new Date(result.rows[0].sessionExpiresAt).getTime(),
          downloadCount: Number(result.rows[0].downloadCount),
        };
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail("a completed APK download should begin the two-hour retention period");
}

function makeHeaders(ip, cookie) {
  const headers = { "x-forwarded-for": ip, "cf-ipcountry": "PK" };
  if (cookie) headers.cookie = cookie;
  return headers;
}

async function requestJson(pathname, { method = "GET", body, ip, cookie } = {}) {
  const response = await fetch(new URL(pathname, apiOrigin), {
    method,
    headers: {
      ...makeHeaders(ip, cookie),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  return { response, data };
}

async function captcha(ip) {
  const { response, data } = await requestJson("/api/security/captcha", {
    method: "POST",
    body: {},
    ip,
  });
  assert.equal(response.status, 201, "CAPTCHA endpoint should create a challenge");
  captchaIds.push(data.id);
  const svg = Buffer.from(data.imageDataUrl.split(",")[1], "base64").toString();
  const answer = svg.match(/<text[^>]*>(\d{4})<\/text>/)?.[1];
  assert.ok(answer, "test should recover the challenge answer from its SVG");
  return { id: data.id, answer };
}

async function createAppRequest(
  ip,
  appName,
  logoObjectKey = null,
  existingChallenge = null,
  deviceFingerprint = null,
) {
  const challenge = existingChallenge ?? await captcha(ip);
  const requestBody = {
    appName,
    websiteUrl: "https://example.org",
    themeColor: "#123456",
    logoObjectKey,
    selectedLanguages: ["en"],
    defaultLanguage: "en",
    enablePullToRefresh: true,
    enableBackToTop: false,
    captchaId: challenge.id,
    captchaAnswer: challenge.answer,
    ...(deviceFingerprint ? { deviceFingerprint } : {}),
  };

  const rejected = await requestJson("/api/apps", {
    method: "POST",
    body: {
      ...requestBody,
      captchaAnswer: challenge.answer === "0000" ? "0001" : "0000",
    },
    ip,
  });
  const deviceCookie = rejected.response
    .headers.getSetCookie()
    .find((value) => value.startsWith("web2app_request_device="))
    ?.split(";")[0];
  trackRequestDeviceCookie(deviceCookie);
  assert.equal(
    rejected.response.status,
    400,
    `invalid CAPTCHA should be rejected with validation status; got ${JSON.stringify(rejected.data)}`,
  );
  assert.match(rejected.data.message, /verification code/i);

  const missingCaptcha = await requestJson("/api/apps", {
    method: "POST",
    body: {
      appName,
      websiteUrl: "https://example.org",
      themeColor: "#123456",
      logoObjectKey,
      selectedLanguages: ["en"],
      defaultLanguage: "en",
    },
    ip,
    cookie: deviceCookie,
  });
  assert.equal(missingCaptcha.response.status, 400, "app submission should still require CAPTCHA");

  const created = await requestJson("/api/apps", {
    method: "POST",
    body: requestBody,
    ip,
    cookie: deviceCookie,
  });
  assert.equal(created.response.status, 201, "valid CAPTCHA should create an app request");
  assert.equal(created.data.status, "queued");
  assert.match(created.data.pin, /^[A-Za-z0-9_~-]{6}$/, "new requests should receive a unique six-character PIN");
  const storedSequence = await pool.query(
    "SELECT sequence_id FROM web2app_app_requests WHERE pin = $1",
    [created.data.pin],
  );
  assert.equal(storedSequence.rowCount, 1);
  assert.match(
    storedSequence.rows[0].sequence_id,
    /^(?:[1-9]\d{0,5}|[A-Za-z]+[1-9]\d{0,5})$/,
    "each new request should have a separate internal sequence ID",
  );
  assert.notEqual(
    storedSequence.rows[0].sequence_id,
    created.data.pin,
    "the internal sequence ID must not be reused as the customer's PIN",
  );
  assert.equal(
    Object.hasOwn(created.data, "sequenceId"),
    false,
    "the internal sequence ID must not be exposed in the customer response",
  );
  assert.ok(Number.isInteger(created.data.queueNumber) && created.data.queueNumber >= 1);
  assert.equal(typeof runApkBuildQueueOnce, "function", "test should be able to process the APK queue");
  await runApkBuildQueueOnce();
  assert.ok(
    Number.isInteger(created.data.estimatedWaitMinutes) &&
      created.data.estimatedWaitMinutes >= created.data.queueNumber,
    "the response should include a queue-based estimated wait",
  );
  assert.equal(
    created.data.estimatedWaitMinutes,
    Math.ceil(created.data.queueNumber / 2) * 60,
    "the estimated wait should account for two parallel APK runners",
  );
  pins.push(created.data.pin);
  const stored = await pool.query(
    `SELECT pin, app_name, website_url, country_code, created_at, expires_at, build_upload_object_key
       FROM web2app_app_requests
      WHERE pin = $1`,
    [created.data.pin],
  );
  assert.equal(stored.rowCount, 1, "the generated PIN should identify one stored database row");
  const storedRequest = stored.rows[0];
  assert.equal(storedRequest.pin, created.data.pin);
  assert.equal(storedRequest.app_name, appName);
  assert.equal(storedRequest.website_url, requestBody.websiteUrl);
  assert.equal(storedRequest.country_code, "PK");
  assert.ok(storedRequest.build_upload_object_key, "new requests should reserve an APK object key");
  assert.equal(
    new Date(storedRequest.expires_at).getTime(),
    Date.parse(created.data.expiresAt),
    "the response expiry should match the value stored in PostgreSQL",
  );
  assert.ok(
    Math.abs(
      new Date(storedRequest.expires_at).getTime() -
        new Date(storedRequest.created_at).getTime() -
        73 * 60 * 60 * 1000,
    ) < 2_000,
    "the request should remain available for 73 hours",
  );
  objectKeys.add(storedRequest.build_upload_object_key);

  let dispatch = globalThis.__capturedDispatches?.findLast(
    (entry) => entry.client_payload?.pin === created.data.pin,
  );
  for (let attempt = 0; !dispatch && attempt < 40; attempt += 1) {
    await runApkBuildQueueOnce?.();
    await new Promise((resolve) => setTimeout(resolve, 50));
    dispatch = globalThis.__capturedDispatches?.findLast(
      (entry) => entry.client_payload?.pin === created.data.pin,
    );
  }
  const dispatchState = await pool.query(
    `SELECT status, build_error, github_build_dispatched_at
       FROM web2app_app_requests
      WHERE pin = $1`,
    [created.data.pin],
  );
  assert.ok(
    dispatch,
    `app creation should dispatch a GitHub repository event; state=${JSON.stringify(dispatchState.rows[0] ?? null)}`,
  );
  assert.equal(dispatch.event_type, "web2app_build");
  assert.ok(
    Object.keys(dispatch.client_payload).length <= 10,
    "repository_dispatch client_payload must stay within GitHub's 10-property limit",
  );
  assert.equal(dispatch.client_payload.pin, created.data.pin);
  assert.equal(dispatch.client_payload.app.appName, appName);
  assert.equal(dispatch.client_payload.app.websiteUrl, requestBody.websiteUrl);
  assert.equal(dispatch.client_payload.app.themeColor, requestBody.themeColor);
  assert.equal(
    dispatch.client_payload.app.applicationId,
    `com.webtoappcloud.app.p${created.data.pin.toLowerCase()}`,
  );
  assert.deepEqual(
    dispatch.client_payload.app.selectedLanguages,
    requestBody.selectedLanguages,
  );
  assert.equal(
    dispatch.client_payload.app.defaultLanguage,
    requestBody.defaultLanguage,
  );
  assert.equal(
    dispatch.client_payload.app.enablePullToRefresh,
    requestBody.enablePullToRefresh,
  );
  assert.equal(
    dispatch.client_payload.app.enableBackToTop,
    requestBody.enableBackToTop,
  );
  assert.ok(
    Number.isFinite(Date.parse(dispatch.client_payload.buildRequestedAt)),
    "customer dispatch should include the request creation time for end-to-end timing",
  );
  assert.ok(dispatch.client_payload.callbacks.artifactUploadUrl);
  assert.ok(dispatch.client_payload.callbacks.startedUrl);
  assert.ok(dispatch.client_payload.callbacks.completeUrl);
  assert.ok(dispatch.client_payload.callbacks.failedUrl);
  return {
    ...created.data,
    payload: dispatch.client_payload,
    apkObjectKey: stored.rows[0].build_upload_object_key,
  };
}

async function runDailyRequestLimitPath() {
  const ip = `198.51.100.${nextIp++}`;
  const deviceFingerprint = keyedDigest(`integration-device:${randomUUID()}`);
  clientIps.push(ip);
  trackRateLimitKeys(ip, deviceFingerprint);
  const firstRequest = await createAppRequest(
    ip,
    "Daily limit first request",
    null,
    null,
    deviceFingerprint,
  );

  const challenge = await captcha(ip);
  const secondRequestName = `Daily limit ${randomUUID().slice(0, 12)}`;
  const secondRequestStartedAt = new Date();
  const secondRequest = await requestJson("/api/apps", {
    method: "POST",
    ip,
    body: {
      appName: secondRequestName,
      websiteUrl: "https://example.org",
      themeColor: "#123456",
      logoObjectKey: null,
      selectedLanguages: ["en"],
      defaultLanguage: "en",
      enablePullToRefresh: false,
      enableBackToTop: true,
      captchaId: challenge.id,
      captchaAnswer: challenge.answer,
    },
  });
  const unexpectedRequests = await pool.query(
    `SELECT pin, build_upload_object_key
       FROM web2app_app_requests
      WHERE app_name = $1
        AND website_url = $2
        AND created_at >= $3`,
    [secondRequestName, "https://example.org", secondRequestStartedAt],
  );
  for (const request of unexpectedRequests.rows) {
    pins.push(request.pin);
    if (request.build_upload_object_key) {
      objectKeys.add(request.build_upload_object_key);
    }
  }
  assert.equal(
    secondRequest.response.status,
    429,
    `a cooldown-rejected request should return 429: ${JSON.stringify(secondRequest.data)}`,
  );
  assert.equal(
    unexpectedRequests.rowCount,
    0,
    "a cooldown-rejected request must not be persisted",
  );
  assert.match(secondRequest.data.message, /start another app build.*about/i);
  const retryAfterSeconds = Number(secondRequest.response.headers.get("retry-after"));
  assert.ok(retryAfterSeconds > 43_000 && retryAfterSeconds <= 43_200);
  await pool.query(
    "UPDATE web2app_app_requests SET status = 'failed' WHERE pin = $1",
    [firstRequest.pin],
  );

  const secondIp = `198.51.100.${nextIp++}`;
  clientIps.push(secondIp);
  trackRateLimitKeys(secondIp);
  const deviceCheck = await requestJson("/api/apps/request-eligibility", {
    method: "POST",
    ip: secondIp,
    body: { deviceFingerprint },
  });
  assert.equal(deviceCheck.response.status, 200);
  assert.equal(deviceCheck.data.allowed, false);
  assert.equal(deviceCheck.data.reason, "cooldown");
  assert.ok(
    deviceCheck.data.retryAfterSeconds > 43_000 &&
      deviceCheck.data.retryAfterSeconds <= 43_200,
    "the same device fingerprint should stay blocked after its IP changes",
  );
}

async function runLogoUploadPath(driver) {
  process.env.FILE_STORAGE_DRIVER = driver;
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  const logoBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/J5cAAAAASUVORK5CYII=",
    "base64",
  );
  const originalPublicBaseUrl = process.env.PUBLIC_BASE_URL;
  const originalReplitDevDomain = process.env.REPLIT_DEV_DOMAIN;
  let uploadTicket;
  try {
    if (driver === "local") {
      delete process.env.PUBLIC_BASE_URL;
      delete process.env.REPLIT_DEV_DOMAIN;
    }
    uploadTicket = await requestJson("/api/uploads/request-url", {
      method: "POST",
      ip,
      body: {
        fileName: "integration-logo.png",
        contentType: "image/png",
        sizeBytes: logoBytes.length,
        purpose: "app_logo",
      },
    });
  } finally {
    if (originalPublicBaseUrl === undefined) delete process.env.PUBLIC_BASE_URL;
    else process.env.PUBLIC_BASE_URL = originalPublicBaseUrl;
    if (originalReplitDevDomain === undefined) delete process.env.REPLIT_DEV_DOMAIN;
    else process.env.REPLIT_DEV_DOMAIN = originalReplitDevDomain;
  }
  assert.equal(
    uploadTicket.response.status,
    200,
    `logo upload URL creation should not require CAPTCHA; got ${JSON.stringify(uploadTicket.data)}`,
  );
  assert.ok(uploadTicket.data.objectKey);

  const signedUploadUrl = new URL(uploadTicket.data.uploadUrl, apiOrigin);
  if (driver === "local") {
    assert.equal(signedUploadUrl.pathname, "/api/uploads/proxy");
  }
  let uploadResponse;
  if (driver === "local") {
    uploadResponse = await fetch(
      new URL(`${signedUploadUrl.pathname}${signedUploadUrl.search}`, apiOrigin),
      {
        method: "PUT",
        headers: { "content-type": "image/png", "x-forwarded-for": ip },
        body: logoBytes,
      },
    );
  } else {
    uploadResponse = await fetch(signedUploadUrl, {
      method: "PUT",
      headers: { "content-type": "image/png" },
      body: logoBytes,
    });
  }
  assert.equal(uploadResponse.status, 200, `${driver} should store the uploaded logo`);

  const challenge = await captcha(ip);
  const created = await createAppRequest(
    ip,
    `Logo integration ${driver}`,
    uploadTicket.data.objectKey,
    challenge,
  );
  assert.ok(
    created.payload.app.logoUrl?.endsWith(`/api/files/${uploadTicket.data.objectKey}`),
    "the build payload should reference the uploaded logo through the public file route",
  );

  const servedLogo = await fetch(
    new URL(`/api/files/${uploadTicket.data.objectKey}`, apiOrigin),
  );
  assert.equal(servedLogo.status, 200, "the stored logo should be available to the build worker");
  assert.equal(servedLogo.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await servedLogo.arrayBuffer()), logoBytes);
  const cancelledBuild = await requestJson(
    callbackPath(created.payload.callbacks.failedUrl),
    {
      method: "POST",
      ip,
      body: { errorMessage: "The upload-only fixture does not require a native build." },
    },
  );
  assert.equal(
    cancelledBuild.response.status,
    200,
    "the logo-only fixture should release its reserved queue slot",
  );
  return uploadTicket.data.objectKey;
}

function callbackPath(callbackUrl) {
  const url = new URL(callbackUrl);
  return `${url.pathname}${url.search}`;
}

async function accessPin(ip, pin) {
  const challenge = await captcha(ip);
  return requestJson("/api/apps/access", {
    method: "POST",
    body: { pin, captchaId: challenge.id, captchaAnswer: challenge.answer },
    ip,
  });
}

function allocateTestIp() {
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  return ip;
}

async function submitReview(pin, overrides = {}) {
  const ip = allocateTestIp();
  const challenge = await captcha(ip);
  return requestJson("/api/reviews", {
    method: "POST",
    ip,
    body: {
      pin,
      rating: 5,
      badge: "diamond",
      comment: "A clear and helpful service.",
      captchaId: challenge.id,
      captchaAnswer: challenge.answer,
      ...overrides,
    },
  });
}

async function createReadyButUndownloadedRequest(appName) {
  process.env.FILE_STORAGE_DRIVER = "local";
  const ip = allocateTestIp();
  const created = await createAppRequest(ip, appName);
  const uploadUrl = new URL(created.payload.callbacks.artifactUploadUrl);
  const upload = await fetch(
    new URL(`${uploadUrl.pathname}${uploadUrl.search}`, apiOrigin),
    {
      method: "PUT",
      headers: {
        "content-type": APK_MIME,
        "x-forwarded-for": ip,
        "cf-ipcountry": "PK",
      },
      body: APK_BYTES,
    },
  );
  assert.equal(upload.status, 200);
  const completed = await requestJson(callbackPath(created.payload.callbacks.completeUrl), {
    method: "POST",
    body: {
      artifactId: String(7_900_000 + pins.length),
      runId: String(8_900_000 + pins.length),
    },
    ip,
  });
  assert.equal(completed.response.status, 200);
  return { ...created, ip };
}

async function runStorageHappyPath(driver) {
  process.env.FILE_STORAGE_DRIVER = driver;
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  const created = await createAppRequest(ip, `Integration ${driver}`);

  const wrongPin = created.pin === "000000" ? "000001" : "000000";
  const invalidAccess = await accessPin(ip, wrongPin);
  assert.equal(invalidAccess.response.status, 401);
  assert.equal(invalidAccess.data.message, "The PIN or verification code is invalid.");

  const uploadUrl = new URL(created.payload.callbacks.artifactUploadUrl);
  let uploadResponse;
  if (driver === "local") {
    uploadResponse = await fetch(new URL(`${uploadUrl.pathname}${uploadUrl.search}`, apiOrigin), {
      method: "PUT",
      headers: { "content-type": APK_MIME, "x-forwarded-for": ip },
      body: APK_BYTES,
    });
  } else {
    assert.ok(uploadUrl.searchParams.has("X-Amz-Signature"), "S3 upload should use a signed URL");
    uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "content-type": APK_MIME },
      body: APK_BYTES,
    });
  }
  assert.equal(uploadResponse.status, 200, `${driver} APK upload should succeed`);

  const artifactMetadata = {
    artifactId: String(7_000_000 + pins.length),
    runId: String(8_000_000 + pins.length),
  };
  const completed = await requestJson(callbackPath(created.payload.callbacks.completeUrl), {
    method: "POST",
    body: artifactMetadata,
    ip,
  });
  assert.equal(completed.response.status, 200);
  assert.deepEqual(completed.data, { success: true });
  const savedArtifact = await pool.query(
    `SELECT github_artifact_id, github_run_id
       FROM web2app_app_requests
      WHERE pin = $1`,
    [created.pin],
  );
  assert.equal(savedArtifact.rows[0].github_artifact_id, artifactMetadata.artifactId);
  assert.equal(savedArtifact.rows[0].github_run_id, artifactMetadata.runId);

  const pinAccess = await accessPin(ip, created.pin);
  assert.equal(pinAccess.response.status, 200);
  assert.equal(pinAccess.data.status, "ready");
  assert.equal(pinAccess.data.isUnlocked, true, "downloads are globally unlocked by default");
  const appCookie = pinAccess.response.headers
    .getSetCookie()
    .find((value) => value.startsWith("web2app_app_session="))
    ?.split(";")[0];
  assert.ok(appCookie, "PIN access should create an app session cookie");

  if (!adminCookie) {
    const rejectedChallenge = await captcha(ip);
    const rejectedLogin = await requestJson("/api/admin/login", {
      method: "POST",
      ip,
      body: {
        loginId: ADMIN_LOGIN_ID,
        captchaId: rejectedChallenge.id,
        captchaAnswer: rejectedChallenge.answer === "0000" ? "0001" : "0000",
      },
    });
    assert.equal(rejectedLogin.response.status, 401, "admin login should require a valid CAPTCHA");

    const wrongIdChallenge = await captcha(ip);
    const wrongIdLogin = await requestJson("/api/admin/login", {
      method: "POST",
      ip,
      body: {
        loginId: `${ADMIN_LOGIN_ID}wrong`,
        captchaId: wrongIdChallenge.id,
        captchaAnswer: wrongIdChallenge.answer,
      },
    });
    assert.equal(wrongIdLogin.response.status, 401, "admin login should reject an incorrect private ID");

    const loginChallenge = await captcha(ip);
    const login = await requestJson("/api/admin/login", {
      method: "POST",
      ip,
      body: {
        loginId: ADMIN_LOGIN_ID,
        captchaId: loginChallenge.id,
        captchaAnswer: loginChallenge.answer,
      },
    });
    assert.equal(login.response.status, 200);
    if (login.data.username === ADMIN_DISPLAY_NAME) {
      adminUsername = ADMIN_DISPLAY_NAME;
    }
    adminCookie = rememberAdminSession(login.response);
    assert.ok(adminCookie, "admin login should create an admin session");
  }

  const currentAdminSession = await requestJson("/api/admin/session", {
    ip,
    cookie: adminCookie,
  });
  assert.equal(currentAdminSession.response.status, 200);
  const currentSessionExpiry = Date.parse(currentAdminSession.data.expiresAt);
  const extendedAdminSession = await requestJson("/api/admin/session/extend", {
    method: "POST",
    ip,
    cookie: adminCookie,
  });
  assert.equal(extendedAdminSession.response.status, 200);
  const extendedSessionExpiry = Date.parse(extendedAdminSession.data.expiresAt);
  assert.ok(
    Math.abs(extendedSessionExpiry - currentSessionExpiry - 15 * 60 * 1000) < 2_000,
    "one extension click should add exactly 15 minutes",
  );
  assert.ok(
    extendedAdminSession.response.headers
      .getSetCookie()
      .some((value) => value.startsWith("web2app_admin_session=")),
    "the extended session cookie should be refreshed",
  );
  const confirmedAdminSession = await requestJson("/api/admin/session", {
    ip,
    cookie: adminCookie,
  });
  assert.equal(confirmedAdminSession.response.status, 200);
  assert.ok(
    Date.parse(confirmedAdminSession.data.expiresAt) >= extendedSessionExpiry,
    "normal admin requests must preserve an explicit session extension",
  );

  if (!adminTotpScenariosTested) {
  const initialLoginOptions = await requestJson("/api/admin/login-options", {
    ip,
  });
  assert.deepEqual(initialLoginOptions.data, {
    totpEnabled: false,
    captchaRequired: true,
  });
  const totpSetup = await requestJson("/api/admin/totp/setup", {
    method: "POST",
    ip,
    cookie: adminCookie,
    body: {},
  });
  assert.equal(totpSetup.response.status, 200);
  assert.match(totpSetup.data.secret, /^[A-Z2-7]{32}$/);
  assert.match(totpSetup.data.otpauthUri, /^otpauth:\/\/totp\//);
  const confirmationCounter = Math.floor(Date.now() / 30_000);
  const enabledTotp = await requestJson("/api/admin/totp/enable", {
    method: "POST",
    ip,
    cookie: adminCookie,
    body: { code: totpForCounter(totpSetup.data.secret, confirmationCounter) },
  });
  assert.equal(enabledTotp.response.status, 200);
  assert.equal(enabledTotp.data.enabled, true);
  assert.equal(enabledTotp.data.recoveryCodes.length, 10);
  const storedTotp = await pool.query(
    `SELECT totp_enabled, totp_secret_encrypted
       FROM web2app_admin_users
      WHERE totp_enabled = true
        AND totp_secret_encrypted IS NOT NULL
      ORDER BY id
      LIMIT 1`,
  );
  assert.equal(storedTotp.rows[0].totp_enabled, true);
  assert.ok(storedTotp.rows[0].totp_secret_encrypted);
  assert.notEqual(storedTotp.rows[0].totp_secret_encrypted, totpSetup.data.secret);

  const enabledLoginOptions = await requestJson("/api/admin/login-options", { ip });
  assert.deepEqual(enabledLoginOptions.data, {
    totpEnabled: true,
    captchaRequired: false,
  });
  const authenticatorCode = totpForCounter(
    totpSetup.data.secret,
    Math.floor(Date.now() / 30_000) + 1,
  );
  const authenticatorLoginIp = `198.51.100.${nextIp++}`;
  trackRateLimitKeys(authenticatorLoginIp);
  const authenticatorLogin = await requestJson("/api/admin/login", {
    method: "POST",
    ip: authenticatorLoginIp,
    body: {
      loginId: ADMIN_LOGIN_ID,
      authenticatorCode,
    },
  });
  assert.equal(authenticatorLogin.response.status, 200, "TOTP login should not require CAPTCHA");
  assert.ok(
    Number.isFinite(Date.parse(authenticatorLogin.data.expiresAt)),
    "successful TOTP login should return the session expiry required by the response schema",
  );
  adminCookie = rememberAdminSession(authenticatorLogin.response);
  assert.ok(adminCookie, "successful TOTP login should set an admin session cookie");
  const authenticatedSession = await requestJson("/api/admin/session", {
    ip: authenticatorLoginIp,
    cookie: adminCookie,
  });
  assert.equal(authenticatedSession.response.status, 200);
  assert.ok(Number.isFinite(Date.parse(authenticatedSession.data.expiresAt)));
  const replayIp = `198.51.100.${nextIp++}`;
  trackRateLimitKeys(replayIp);
  const replayedTotpLogin = await requestJson("/api/admin/login", {
    method: "POST",
    ip: replayIp,
    body: { loginId: ADMIN_LOGIN_ID, authenticatorCode },
  });
  assert.equal(replayedTotpLogin.response.status, 401, "a TOTP code must not be reused");

  const failedAuthenticatorIp = `198.51.100.${nextIp++}`;
  trackRateLimitKeys(failedAuthenticatorIp);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const failedLogin = await requestJson("/api/admin/login", {
      method: "POST",
      ip: failedAuthenticatorIp,
      body: { loginId: ADMIN_LOGIN_ID, authenticatorCode: "NOPE00" },
    });
    assert.equal(failedLogin.response.status, 401);
  }
  const captchaGateOptions = await requestJson("/api/admin/login-options", {
    ip: failedAuthenticatorIp,
  });
  assert.equal(captchaGateOptions.data.captchaRequired, true);
  const captchaGate = await captcha(failedAuthenticatorIp);
  const captchaProtectedRecoveryLogin = await requestJson("/api/admin/login", {
    method: "POST",
    ip: failedAuthenticatorIp,
    body: {
      loginId: ADMIN_LOGIN_ID,
      authenticatorCode: enabledTotp.data.recoveryCodes[1],
      captchaId: captchaGate.id,
      captchaAnswer: captchaGate.answer,
    },
  });
  assert.equal(captchaProtectedRecoveryLogin.response.status, 200);
  rememberAdminSession(captchaProtectedRecoveryLogin.response);

  const recoveryLoginIp = `198.51.100.${nextIp++}`;
  trackRateLimitKeys(recoveryLoginIp);
  const recoveryCode = enabledTotp.data.recoveryCodes[0];
  const recoveryLogin = await requestJson("/api/admin/login", {
    method: "POST",
    ip: recoveryLoginIp,
    body: { loginId: ADMIN_LOGIN_ID, authenticatorCode: recoveryCode },
  });
  assert.equal(recoveryLogin.response.status, 200, "a recovery code should sign in once");
  rememberAdminSession(recoveryLogin.response);
  const reusedRecoveryIp = `198.51.100.${nextIp++}`;
  trackRateLimitKeys(reusedRecoveryIp);
  const reusedRecoveryLogin = await requestJson("/api/admin/login", {
    method: "POST",
    ip: reusedRecoveryIp,
    body: { loginId: ADMIN_LOGIN_ID, authenticatorCode: recoveryCode },
  });
  assert.equal(reusedRecoveryLogin.response.status, 401, "a recovery code must not work twice");
  adminTotpScenariosTested = true;
  }

  const storedLock = await pool.query(
    "SELECT is_unlocked FROM web2app_app_requests WHERE pin = $1",
    [created.pin],
  );
  assert.equal(storedLock.rows[0].is_unlocked, false);

  const previousSettings = await requestJson("/api/admin/site-settings", {
    ip,
    cookie: adminCookie,
  });
  assert.equal(previousSettings.response.status, 200);
  const originalSettings = previousSettings.data;
  try {
    const lockedSettings = await requestJson("/api/admin/site-settings", {
      method: "PUT",
      ip,
      cookie: adminCookie,
      body: { ...originalSettings, downloadFeeRequired: true },
    });
    assert.equal(lockedSettings.response.status, 200);
    assert.equal(
      lockedSettings.data.downloadFeeRequired,
      true,
      "admin site settings should enable the global download fee lock",
    );

    const lockedStatus = await requestJson("/api/apps/current", {
      ip,
      cookie: appCookie,
    });
    assert.equal(lockedStatus.response.status, 200);
    assert.equal(lockedStatus.data.isUnlocked, false);

    const lockedAvailability = await requestJson("/api/apps/current/download/availability", {
      ip,
      cookie: appCookie,
    });
    assert.equal(lockedAvailability.response.status, 403);
    assert.equal(lockedAvailability.data.available, undefined);

    const lockedDownload = await fetch(new URL("/api/apps/current/download", apiOrigin), {
      headers: { cookie: appCookie, "x-forwarded-for": ip },
    });
    assert.equal(lockedDownload.status, 403);
    assert.notDeepEqual(
      Buffer.from(await lockedDownload.arrayBuffer()),
      APK_BYTES,
      "a globally locked request must not stream APK bytes",
    );
    const statusAfterLockedDownload = await requestJson("/api/apps/current", {
      ip,
      cookie: appCookie,
    });
    assert.equal(statusAfterLockedDownload.data.downloadCount, 0);

    const individuallyUnlocked = await requestJson(`/api/admin/apps/${created.pin}`, {
      method: "PATCH",
      ip,
      cookie: adminCookie,
      body: { isUnlocked: true },
    });
    assert.equal(
      individuallyUnlocked.response.status,
      200,
      `admin should unlock the ready request: ${JSON.stringify(individuallyUnlocked.data)}`,
    );
    assert.equal(individuallyUnlocked.data.isUnlocked, true);

    const unlockedStatus = await requestJson("/api/apps/current", {
      ip,
      cookie: appCookie,
    });
    assert.equal(unlockedStatus.response.status, 200);
    assert.equal(unlockedStatus.data.isUnlocked, true);

    const unlockedAvailability = await requestJson("/api/apps/current/download/availability", {
      ip,
      cookie: appCookie,
    });
    assert.equal(unlockedAvailability.response.status, 200);
    assert.deepEqual(unlockedAvailability.data, { available: true });

    const unlockedDownload = await fetch(new URL("/api/apps/current/download", apiOrigin), {
      headers: { cookie: appCookie, "x-forwarded-for": ip },
    });
    assert.equal(unlockedDownload.status, 200);
    assert.deepEqual(Buffer.from(await unlockedDownload.arrayBuffer()), APK_BYTES);
  } finally {
    const restoredSettings = await requestJson("/api/admin/site-settings", {
      method: "PUT",
      ip,
      cookie: adminCookie,
      body: originalSettings,
    });
    assert.equal(restoredSettings.response.status, 200);
    assert.deepEqual(
      restoredSettings.data,
      originalSettings,
      "the integration test should restore the previous global download policy",
    );
  }

  const effectiveStatus = await requestJson("/api/apps/current", {
    ip,
    cookie: appCookie,
  });
  assert.equal(
    effectiveStatus.data.isUnlocked,
    true,
    "an individually unlocked request should remain available after restoring global settings",
  );

  const availability = await requestJson("/api/apps/current/download/availability", {
    ip,
    cookie: appCookie,
  });
  assert.equal(availability.response.status, 200);
  assert.deepEqual(availability.data, { available: true });

  const download = await fetch(new URL("/api/apps/current/download", apiOrigin), {
    headers: { cookie: appCookie, "x-forwarded-for": ip },
  });
  assert.equal(download.status, 200, "PIN holder should download an unlocked APK");
  assert.equal(download.headers.get("content-type"), APK_MIME);
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
  assert.match(download.headers.get("content-disposition"), /\.apk"/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), APK_BYTES);
  const downloadExpiry = await waitForPostDownloadExpiry(created.pin, 2);
  assert.equal(downloadExpiry.downloadCount, 2);
  const statusWithDownloadCount = await requestJson("/api/apps/current", {
    ip,
    cookie: appCookie,
  });
  assert.equal(statusWithDownloadCount.response.status, 200);
  assert.equal(statusWithDownloadCount.data.downloadCount, 2);
  assert.ok(
    Math.abs(downloadExpiry.appExpiresAt - downloadExpiry.sessionExpiresAt) < 1_000,
    "the PIN session should expire with the downloaded app record",
  );

  return { pin: created.pin, ip, appCookie, apkObjectKey: created.apkObjectKey };
}

async function runReviewEligibilityPath(downloadedBuild, deletedBuild) {
  const unusedPin = "R" + randomUUID().replace(/-/g, "").slice(0, 5).toUpperCase();
  const invalidPin = await submitReview(unusedPin);
  assert.equal(invalidPin.response.status, 400);
  assert.equal(invalidPin.data.code, "invalid_pin");

  const queuedIp = allocateTestIp();
  const queued = await createAppRequest(queuedIp, `Review queued ${randomUUID()}`);
  const queuedReview = await submitReview(queued.pin);
  assert.equal(queuedReview.response.status, 409);
  assert.equal(queuedReview.data.code, "build_not_complete");

  const adminRequest = await requestJson(
    `/api/admin/apps?page=1&pageSize=10&pin=${queued.pin}`,
    { ip: queuedIp, cookie: adminCookie },
  );
  assert.equal(adminRequest.response.status, 200);
  assert.equal(adminRequest.data.items[0]?.countryCode, "PK");
  assert.equal(
    Object.hasOwn(queued.data ?? {}, "countryCode"),
    false,
    "the customer request response must not disclose the request country",
  );
  const releaseQueuedFixture = await requestJson(
    callbackPath(queued.payload.callbacks.failedUrl),
    {
      method: "POST",
      ip: queuedIp,
      body: { errorMessage: "The queued review fixture has finished its check." },
    },
  );
  assert.equal(releaseQueuedFixture.response.status, 200);

  const failedIp = allocateTestIp();
  const failed = await createAppRequest(failedIp, `Review failed ${randomUUID()}`);
  const failedCallback = await requestJson(callbackPath(failed.payload.callbacks.failedUrl), {
    method: "POST",
    ip: failedIp,
    body: { errorMessage: "Integration test build failure" },
  });
  assert.equal(failedCallback.response.status, 200);
  const failedReview = await submitReview(failed.pin);
  assert.equal(failedReview.response.status, 409);
  assert.equal(failedReview.data.code, "build_failed");

  const undownloaded = await createReadyButUndownloadedRequest(
    `Review undownloaded ${randomUUID()}`,
  );
  const undownloadedReview = await submitReview(undownloaded.pin);
  assert.equal(undownloadedReview.response.status, 409);
  assert.equal(undownloadedReview.data.code, "download_required");

  const deletedPending = await submitReview(deletedBuild.pin);
  assert.equal(deletedPending.response.status, 202);
  assert.equal(deletedPending.data.status, "pending");
  const deletedPendingHash = requestPinHash(deletedBuild.pin);
  const [pendingContent] = (
    await pool.query(
      "SELECT id FROM web2app_customer_reviews WHERE pin_hash = $1",
      [deletedPendingHash],
    )
  ).rows;
  assert.ok(pendingContent?.id);
  const pendingQueue = await requestJson(
    "/api/admin/reviews?page=1&pageSize=100&status=pending",
    { ip: deletedBuild.ip, cookie: adminCookie },
  );
  assert.equal(pendingQueue.response.status, 200);
  const pendingItem = pendingQueue.data.items.find(
    (review) => review.id === pendingContent.id,
  );
  assert.ok(pendingItem, "a new review should appear in the admin approval queue");
  assert.equal(Object.hasOwn(pendingItem, "pin"), false);
  const deletedPendingReview = await requestJson(
    `/api/admin/reviews/${pendingContent.id}`,
    { method: "DELETE", ip: deletedBuild.ip, cookie: adminCookie },
  );
  assert.equal(deletedPendingReview.response.status, 200);
  const duplicateAfterPendingRemoval = await submitReview(deletedBuild.pin);
  assert.equal(duplicateAfterPendingRemoval.response.status, 409);
  assert.equal(duplicateAfterPendingRemoval.data.code, "already_submitted");

  await runApkStorageUnavailablePath(downloadedBuild);

  const downloadedExpiry = await waitForPostDownloadExpiry(
    downloadedBuild.pin,
    3,
  );
  assert.ok(downloadedExpiry.downloadCount >= 3);
  await pool.query(
    `UPDATE web2app_app_requests
        SET expires_at = NOW() - INTERVAL '1 second',
            play_store_profile_expires_at = NOW() - INTERVAL '1 second'
      WHERE pin = $1`,
    [downloadedBuild.pin],
  );
  const { cleanupExpiredRequests } = await import(
    `${pathToFileURL(new URL("../dist/expiry-cleanup.mjs", import.meta.url).pathname)}?review-expiry=${randomUUID()}`
  );
  await cleanupExpiredRequests();
  const removedRequest = await pool.query(
    "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
    [downloadedBuild.pin],
  );
  assert.equal(removedRequest.rowCount, 0, "the test APK/profile record should expire");
  const downloadedLedger = await pool.query(
    `SELECT country_code, build_state, downloaded_at, masked_app_name
       FROM web2app_request_pin_registry
      WHERE pin_hash = $1`,
    [requestPinHash(downloadedBuild.pin)],
  );
  assert.equal(downloadedLedger.rows[0]?.country_code, "PK");
  assert.equal(downloadedLedger.rows[0]?.build_state, "ready");
  assert.ok(downloadedLedger.rows[0]?.downloaded_at);
  assert.ok(downloadedLedger.rows[0]?.masked_app_name);

  const approvedCandidate = await submitReview(downloadedBuild.pin, {
    rating: 4,
    badge: "gold",
    comment: "The APK was easy to download.",
  });
  assert.equal(approvedCandidate.response.status, 202);
  const approvedHash = requestPinHash(downloadedBuild.pin);
  const [review] = (
    await pool.query(
      "SELECT id, masked_app_name FROM web2app_customer_reviews WHERE pin_hash = $1",
      [approvedHash],
    )
  ).rows;
  assert.ok(review?.id);
  const unpublishedReviews = await requestJson(
    "/api/public/reviews?page=1&pageSize=50",
  );
  assert.equal(
    unpublishedReviews.data.items.some((item) => item.id === review.id),
    false,
    "pending reviews must not be public",
  );
  const approval = await requestJson(
    `/api/admin/reviews/${review.id}/approve`,
    { method: "POST", ip: downloadedBuild.ip, cookie: adminCookie },
  );
  assert.equal(approval.response.status, 200);
  const publicReviews = await requestJson(
    "/api/public/reviews?page=1&pageSize=50",
  );
  const publishedReview = publicReviews.data.items.find(
    (item) => item.id === review.id,
  );
  assert.ok(publishedReview, "an approved review should become publicly visible");
  assert.equal(publishedReview.countryCode, "PK");
  assert.equal(publishedReview.maskedAppName, review.masked_app_name);
  assert.equal(Object.hasOwn(publishedReview, "pin"), false);
  assert.equal(Object.hasOwn(publishedReview, "websiteUrl"), false);
  const removedPublished = await requestJson(
    `/api/admin/reviews/${review.id}`,
    { method: "DELETE", ip: downloadedBuild.ip, cookie: adminCookie },
  );
  assert.equal(removedPublished.response.status, 200);
  const publicAfterRemoval = await requestJson(
    "/api/public/reviews?page=1&pageSize=50",
  );
  assert.equal(
    publicAfterRemoval.data.items.some((item) => item.id === review.id),
    false,
  );
  const duplicateAfterPublishedRemoval = await submitReview(downloadedBuild.pin);
  assert.equal(duplicateAfterPublishedRemoval.response.status, 409);
  assert.equal(duplicateAfterPublishedRemoval.data.code, "already_submitted");

  const overlongComment = await submitReview(downloadedBuild.pin, {
    comment: "x".repeat(501),
  });
  assert.equal(overlongComment.response.status, 400);

  await runReviewRetentionAndPaginationPath();
}

async function runApkStorageUnavailablePath(downloadedBuild) {
  process.env.FILE_STORAGE_DRIVER = "s3";
  const pinAccess = await accessPin(downloadedBuild.ip, downloadedBuild.pin);
  assert.equal(pinAccess.response.status, 200);
  const appCookie = pinAccess.response.headers
    .getSetCookie()
    .find((value) => value.startsWith("web2app_app_session="))
    ?.split(";")[0];
  assert.ok(appCookie, "PIN access should create a fresh app session cookie");

  unavailableS3Keys.add(downloadedBuild.apkObjectKey);
  try {
    const availability = await requestJson(
      "/api/apps/current/download/availability",
      { ip: downloadedBuild.ip, cookie: appCookie },
    );
    assert.equal(
      availability.response.status,
      503,
      "a temporary storage outage must not report a completed APK as missing",
    );
    assert.match(availability.data.message, /try again shortly/i);

    const download = await requestJson("/api/apps/current/download", {
      ip: downloadedBuild.ip,
      cookie: appCookie,
    });
    assert.equal(
      download.response.status,
      503,
      "the APK download route must report a temporary storage failure",
    );
    assert.match(download.data.message, /storage could not serve it/i);
  } finally {
    unavailableS3Keys.delete(downloadedBuild.apkObjectKey);
  }
}

async function runReviewRetentionAndPaginationPath() {
  const oldPendingPins = Array.from({ length: 100 }, (_, index) =>
    `OLD${String(index).padStart(3, "0")}`.slice(0, 6),
  );
  const publicFixturePins = Array.from({ length: 11 }, (_, index) =>
    `PUB${String(index).padStart(3, "0")}`.slice(0, 6),
  );
  const retentionPin = "NEW" + randomUUID().replace(/-/g, "").slice(0, 3).toUpperCase();
  const allFixturePins = [...oldPendingPins, ...publicFixturePins, retentionPin];
  const hashes = allFixturePins.map(requestPinHash);
  hashes.forEach((hash) => reviewFixtureHashes.add(hash));
  const now = Date.now();
  const allReviewedPins = [...oldPendingPins, ...publicFixturePins];
  const reviewedHashes = allReviewedPins.map(requestPinHash);
  const maskedNames = allReviewedPins.map((pin, index) =>
    publicFixturePins.includes(pin)
      ? `Pagination review ${String(index).padStart(3, "0")}`
      : "Old retention review",
  );
  await pool.query(
    `INSERT INTO web2app_request_pin_registry
       (pin_hash, country_code, build_state, downloaded_at, masked_app_name, review_submitted_at)
     SELECT fixture.pin_hash, 'PK', 'ready', NOW(), fixture.masked_name, NOW()
       FROM unnest($1::text[], $2::text[]) AS fixture(pin_hash, masked_name)`,
    [reviewedHashes, maskedNames],
  );
  const createdAt = allReviewedPins.map((pin, index) =>
    new Date(
      now -
        (publicFixturePins.includes(pin)
          ? (index - oldPendingPins.length) * 10
          : 30_000 + index * 10),
    ),
  );
  const statuses = allReviewedPins.map((pin) =>
    publicFixturePins.includes(pin) ? "approved" : "pending",
  );
  const approvals = allReviewedPins.map((pin) =>
    publicFixturePins.includes(pin) ? new Date() : null,
  );
  await pool.query(
    `INSERT INTO web2app_customer_reviews
       (pin_hash, masked_app_name, rating, badge, comment, status, created_at, approved_at)
     SELECT fixture.pin_hash, fixture.masked_name, 5, 'silver', 'Pagination fixture',
            fixture.status, fixture.created_at, fixture.approved_at
       FROM unnest(
         $1::text[], $2::text[], $3::text[], $4::timestamptz[], $5::timestamptz[]
       ) AS fixture(pin_hash, masked_name, status, created_at, approved_at)`,
    [reviewedHashes, maskedNames, statuses, createdAt, approvals],
  );
  const [retentionHash] = [requestPinHash(retentionPin)];
  reviewFixtureHashes.add(retentionHash);
  await pool.query(
    `INSERT INTO web2app_request_pin_registry
       (pin_hash, country_code, build_state, downloaded_at, masked_app_name)
     VALUES ($1, 'PK', 'ready', NOW(), 'Retention newest app')`,
    [retentionHash],
  );
  const retentionSubmission = await submitReview(retentionPin, {
    badge: "diamond",
    comment: "This review triggers the 100-item retention limit.",
  });
  assert.equal(retentionSubmission.response.status, 202);
  const totalAfterRetention = await pool.query(
    "SELECT COUNT(*)::int AS total FROM web2app_customer_reviews",
  );
  assert.equal(totalAfterRetention.rows[0]?.total, 100);
  const oldestContent = await pool.query(
    "SELECT 1 FROM web2app_customer_reviews WHERE pin_hash = $1",
    [requestPinHash(oldPendingPins.at(-1))],
  );
  assert.equal(oldestContent.rowCount, 0, "older review content should be pruned");
  const permanentClaim = await pool.query(
    "SELECT review_submitted_at FROM web2app_request_pin_registry WHERE pin_hash = $1",
    [requestPinHash(oldPendingPins.at(-1))],
  );
  assert.ok(
    permanentClaim.rows[0]?.review_submitted_at,
    "pruning review content must preserve the PIN claim",
  );

  for (const status of ["pending", "approved"]) {
    const adminIp = allocateTestIp();
    const firstAdminPage = await requestJson(
      `/api/admin/reviews?page=1&pageSize=10&status=${status}`,
      { ip: adminIp, cookie: adminCookie },
    );
    const secondAdminPage = await requestJson(
      `/api/admin/reviews?page=2&pageSize=10&status=${status}`,
      { ip: adminIp, cookie: adminCookie },
    );
    assert.equal(firstAdminPage.response.status, 200);
    assert.equal(secondAdminPage.response.status, 200);
    const adminReviewDates = [
      ...firstAdminPage.data.items,
      ...secondAdminPage.data.items,
    ].map((item) => Date.parse(item.createdAt));
    assert.deepEqual(
      adminReviewDates,
      [...adminReviewDates].sort((left, right) => right - left),
      `admin ${status} reviews should stay newest-first across pages`,
    );
  }

  const firstPage = await requestJson("/api/public/reviews?page=1&pageSize=10");
  const secondPage = await requestJson("/api/public/reviews?page=2&pageSize=10");
  const fixtureIds = new Set(
    (
      await pool.query(
        "SELECT id FROM web2app_customer_reviews WHERE pin_hash = ANY($1::text[]) AND status = 'approved'",
        [publicFixturePins.map(requestPinHash)],
      )
    ).rows.map((row) => row.id),
  );
  const visibleFixtureIds = [
    ...firstPage.data.items,
    ...secondPage.data.items,
  ]
    .map((item) => item.id)
    .filter((id) => fixtureIds.has(id));
  assert.equal(
    visibleFixtureIds.length,
    11,
    "public review pagination should include all eleven recent approved fixtures",
  );
  const visibleDates = [
    ...firstPage.data.items,
    ...secondPage.data.items,
  ].map((item) => Date.parse(item.createdAt));
  assert.deepEqual(
    visibleDates,
    [...visibleDates].sort((left, right) => right - left),
    "public reviews should be ordered newest first across pages",
  );
}

async function runExpiredRequestPath() {
  process.env.FILE_STORAGE_DRIVER = "s3";
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  const created = await createAppRequest(ip, "Expired integration request");
  const logoObjectKey = `${randomUUID()}.png`;
  const logoBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const apkBytes = Buffer.from("expired integration APK");
  s3Objects.set(logoObjectKey, { bytes: logoBytes, contentType: "image/png" });
  s3Objects.set(created.apkObjectKey, {
    bytes: apkBytes,
    contentType: "application/vnd.android.package-archive",
  });
  objectKeys.add(logoObjectKey);
  await pool.query(
    `UPDATE web2app_app_requests
        SET expires_at = NOW() - INTERVAL '1 second',
            play_store_profile_expires_at = NOW() - INTERVAL '1 second',
            logo_object_key = $2,
            github_artifact_id = NULL
      WHERE pin = $1`,
    [created.pin, logoObjectKey],
  );
  const expiredAccess = await accessPin(ip, created.pin);
  assert.equal(expiredAccess.response.status, 410);
  assert.equal(expiredAccess.data.status, "expired");
  assert.match(expiredAccess.data.message, /will not be reassigned/i);

  const ticketTokenHash = keyedDigest(randomUUID());
  await pool.query(
    `INSERT INTO web2app_upload_tickets
      (token_hash, object_key, content_type, size_bytes, purpose, expires_at)
     VALUES ($1, $2, 'image/png', $3, 'app_logo', NOW() - INTERVAL '1 second')`,
    [ticketTokenHash, logoObjectKey, logoBytes.length],
  );
  const unexpiredTicketTokenHash = keyedDigest(randomUUID());
  const abandonedLogoKey = `${randomUUID()}.png`;
  const abandonedLogoTicketTokenHash = keyedDigest(randomUUID());
  s3Objects.set(abandonedLogoKey, {
    bytes: logoBytes,
    contentType: "image/png",
  });
  objectKeys.add(abandonedLogoKey);
  await pool.query(
    `INSERT INTO web2app_upload_tickets
      (token_hash, object_key, content_type, size_bytes, purpose, expires_at)
     VALUES
       ($1, $2, 'image/png', $3, 'app_logo', NOW() + INTERVAL '2 hours'),
       ($4, $5, 'image/png', $3, 'app_logo', NOW() - INTERVAL '1 second')`,
    [
      unexpiredTicketTokenHash,
      logoObjectKey,
      logoBytes.length,
      abandonedLogoTicketTokenHash,
      abandonedLogoKey,
    ],
  );
  const oldVisitorHash = keyedDigest(`old-analytics:${randomUUID()}`);
  const retainedVisitorHash = keyedDigest(`retained-analytics:${randomUUID()}`);
  await pool.query(
    `INSERT INTO web2app_visitor_analytics (ip_hash, user_agent, visited_at)
     VALUES
       ($1, 'cleanup-test', NOW() - INTERVAL '91 days'),
       ($2, 'cleanup-test', NOW() - INTERVAL '89 days')`,
    [oldVisitorHash, retainedVisitorHash],
  );
  const { cleanupExpiredRequests } = await import(
    `${pathToFileURL(new URL("../dist/expiry-cleanup.mjs", import.meta.url).pathname)}?test=${randomUUID()}`
  );
  const cleanupResult = await cleanupExpiredRequests();
  assert.equal(cleanupResult.skipped, false);
  const oldVisitor = await pool.query(
    "SELECT 1 FROM web2app_visitor_analytics WHERE ip_hash = $1",
    [oldVisitorHash],
  );
  assert.equal(oldVisitor.rowCount, 0, "visitor records older than 90 days should be removed");
  const retainedVisitor = await pool.query(
    "SELECT 1 FROM web2app_visitor_analytics WHERE ip_hash = $1",
    [retainedVisitorHash],
  );
  assert.equal(retainedVisitor.rowCount, 1, "visitor records within the 90-day window should remain");
  await pool.query(
    "DELETE FROM web2app_visitor_analytics WHERE ip_hash = $1",
    [retainedVisitorHash],
  );
  const remaining = await pool.query(
    "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
    [created.pin],
  );
  assert.equal(remaining.rowCount, 0, "expired request removal should delete the active request");
  const retainedPin = await pool.query(
    "SELECT 1 FROM web2app_request_pin_registry WHERE pin_hash = $1",
    [
      createHmac("sha256", TEST_SECRET)
        .update(`webtoappcloud:request-pin-registry:v1:${created.pin}`)
        .digest("hex"),
    ],
  );
  assert.equal(
    retainedPin.rowCount,
    1,
    "the PIN registry must remain after request expiry so the PIN cannot be reassigned",
  );
  const expiredLookupAfterCleanup = await accessPin(ip, created.pin);
  assert.equal(expiredLookupAfterCleanup.response.status, 410);
  assert.equal(expiredLookupAfterCleanup.data.status, "expired");
  const remainingTicket = await pool.query(
    "SELECT 1 FROM web2app_upload_tickets WHERE token_hash = ANY($1::text[])",
    [[ticketTokenHash, unexpiredTicketTokenHash]],
  );
  assert.equal(remainingTicket.rowCount, 0, "related upload tickets should be removed with the app");
  assert.equal(s3Objects.has(logoObjectKey), false, "expired logo files should be removed from storage");
  assert.equal(
    s3Objects.has(abandonedLogoKey),
    false,
    "an abandoned uploaded logo should be deleted when its ticket expires",
  );
  assert.equal(s3Objects.has(created.apkObjectKey), false, "expired APK files should be removed from storage");
  assert.ok(
    globalThis.__deletedGithubArtifacts?.some((artifact) =>
      artifact.url.endsWith("/actions/artifacts/7654321"),
    ),
    "legacy expired build artifacts should be found by PIN and deleted",
  );

  const localAbandonedLogoKey = `${randomUUID()}.png`;
  const localAbandonedTokenHash = keyedDigest(randomUUID());
  const { storedObjectExists, writeStoredImage } = await import(
    `${pathToFileURL(new URL("../dist/storage.mjs", import.meta.url).pathname)}?local-cleanup=${randomUUID()}`
  );
  process.env.FILE_STORAGE_DRIVER = "local";
  await writeStoredImage(localAbandonedLogoKey, "image/png", logoBytes);
  await pool.query(
    `INSERT INTO web2app_upload_tickets
      (token_hash, object_key, content_type, size_bytes, purpose, expires_at)
     VALUES ($1, $2, 'image/png', $3, 'app_logo', NOW() - INTERVAL '1 second')`,
    [localAbandonedTokenHash, localAbandonedLogoKey, logoBytes.length],
  );
  await cleanupExpiredRequests();
  assert.equal(
    await storedObjectExists(localAbandonedLogoKey),
    false,
    "an abandoned local logo should be deleted when its ticket expires",
  );
  process.env.FILE_STORAGE_DRIVER = "s3";

  const failedIp = `198.51.100.${nextIp++}`;
  clientIps.push(failedIp);
  trackRateLimitKeys(failedIp);
  const failed = await createAppRequest(failedIp, "48-hour failed cleanup");
  const failedLogoKey = `${randomUUID()}.png`;
  s3Objects.set(failedLogoKey, { bytes: logoBytes, contentType: "image/png" });
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'failed',
            failed_data_expires_at = NOW() - INTERVAL '1 second',
            expires_at = NOW() + INTERVAL '60 hours',
            play_store_profile_expires_at = NOW() + INTERVAL '10 days',
            logo_object_key = $2
      WHERE pin = $1`,
    [failed.pin, failedLogoKey],
  );

  const activePackageIp = `198.51.100.${nextIp++}`;
  clientIps.push(activePackageIp);
  trackRateLimitKeys(activePackageIp);
  const activePackage = await createAppRequest(activePackageIp, "Active package build");
  const referencedLogoKey = `${randomUUID()}.png`;
  const referencedLogoTokenHash = keyedDigest(randomUUID());
  s3Objects.set(referencedLogoKey, {
    bytes: logoBytes,
    contentType: "image/png",
  });
  objectKeys.add(referencedLogoKey);
  await pool.query(
    "UPDATE web2app_app_requests SET logo_object_key = $2 WHERE pin = $1",
    [activePackage.pin, referencedLogoKey],
  );
  await pool.query(
    `INSERT INTO web2app_upload_tickets
      (token_hash, object_key, content_type, size_bytes, purpose, expires_at)
     VALUES ($1, $2, 'image/png', $3, 'app_logo', NOW() - INTERVAL '1 second')`,
    [referencedLogoTokenHash, referencedLogoKey, logoBytes.length],
  );
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'failed',
            failed_data_expires_at = NOW() - INTERVAL '1 second',
            expires_at = NOW() + INTERVAL '60 hours',
            play_store_profile_expires_at = NOW() + INTERVAL '10 days',
            play_store_status = 'building'
      WHERE pin = $1`,
    [activePackage.pin],
  );

  const recentFailureIp = `198.51.100.${nextIp++}`;
  clientIps.push(recentFailureIp);
  trackRateLimitKeys(recentFailureIp);
  const recentFailure = await createAppRequest(recentFailureIp, "Recent failed build");
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'failed',
            failed_data_expires_at = NOW() + INTERVAL '48 hours',
            expires_at = NOW() + INTERVAL '60 hours',
            play_store_profile_expires_at = NOW() + INTERVAL '10 days'
      WHERE pin = $1`,
    [recentFailure.pin],
  );

  const failedCleanupResult = await cleanupExpiredRequests();
  assert.ok(
    failedCleanupResult.deletedFailedRequests >= 1,
    "failed requests without recent action should be removed after the 48-hour deadline",
  );
  assert.equal(
    s3Objects.has(referencedLogoKey),
    true,
    "an expired upload ticket must not remove a logo still referenced by an app request",
  );
  assert.equal(
    s3Objects.has(failedLogoKey),
    false,
    "the failed request's logo should be removed with its request data",
  );
  const cleanedFailedRequest = await pool.query(
    "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
    [failed.pin],
  );
  assert.equal(cleanedFailedRequest.rowCount, 0);
  const protectedDuringPackageBuild = await pool.query(
    "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
    [activePackage.pin],
  );
  assert.equal(
    protectedDuringPackageBuild.rowCount,
    1,
    "a Play Store package build in progress must not be removed",
  );
  const recentFailedRequest = await pool.query(
    "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
    [recentFailure.pin],
  );
  assert.equal(
    recentFailedRequest.rowCount,
    1,
    "a failed request with remaining time must stay available",
  );
  const expiredFailedLookup = await accessPin(failedIp, failed.pin);
  assert.equal(expiredFailedLookup.response.status, 410);
  assert.equal(expiredFailedLookup.data.status, "expired");
  const failedPinReservation = await pool.query(
    "SELECT 1 FROM web2app_request_pin_registry WHERE pin_hash = $1",
    [
      createHmac("sha256", TEST_SECRET)
        .update(`webtoappcloud:request-pin-registry:v1:${failed.pin}`)
        .digest("hex"),
    ],
  );
  assert.equal(
    failedPinReservation.rowCount,
    1,
    "cleaning failed data must not make its PIN available again",
  );
}

async function runStorageUnavailablePath() {
  process.env.FILE_STORAGE_DRIVER = "s3";
  const ip = allocateTestIp();
  const challenge = await captcha(ip);
  const objectKey = `${randomUUID()}.png`;
  const tokenHash = keyedDigest(randomUUID());
  const logoBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/J5cAAAAASUVORK5CYII=",
    "base64",
  );
  s3Objects.set(objectKey, { bytes: logoBytes, contentType: "image/png" });
  objectKeys.add(objectKey);
  unavailableS3Keys.add(objectKey);
  await pool.query(
    `INSERT INTO web2app_upload_tickets
      (token_hash, object_key, content_type, size_bytes, purpose, expires_at)
     VALUES ($1, $2, 'image/png', $3, 'app_logo', NOW() + INTERVAL '1 hour')`,
    [tokenHash, objectKey, logoBytes.length],
  );
  const response = await requestJson("/api/apps", {
    method: "POST",
    ip,
    body: {
      appName: "Storage Retry",
      websiteUrl: "https://example.org",
      themeColor: "#123456",
      logoObjectKey: objectKey,
      selectedLanguages: ["en"],
      defaultLanguage: "en",
      enablePullToRefresh: false,
      enableBackToTop: false,
      captchaId: challenge.id,
      captchaAnswer: challenge.answer,
    },
  });
  unavailableS3Keys.delete(objectKey);
  assert.equal(
    response.response.status,
    503,
    "a temporary object-storage error should ask the user to retry instead of claiming their logo is missing",
  );
  assert.match(response.data.message, /temporarily unavailable/i);
  const retryableTicket = await pool.query(
    "SELECT 1 FROM web2app_upload_tickets WHERE token_hash = $1",
    [tokenHash],
  );
  assert.equal(retryableTicket.rowCount, 1, "a temporary storage outage should preserve the upload ticket");
}

async function runConcurrentRequestPinPath() {
  process.env.FILE_STORAGE_DRIVER = "local";
  await pool.query(
    `UPDATE web2app_storage_settings
        SET limit_bytes = 1000000000000,
            used_bytes = 0,
            reserved_bytes = 0
      WHERE id = 1`,
  );
  const beforeReservations = await pool.query(
    "SELECT COUNT(*)::int AS count FROM web2app_request_pin_registry",
  );
  const results = await Promise.all(
    Array.from({ length: 12 }, async (_, index) => {
      const ip = allocateTestIp();
      const challenge = await captcha(ip);
      return requestJson("/api/apps", {
        method: "POST",
        ip,
        body: {
          appName: `Parallel ${index + 1}`,
          websiteUrl: "https://example.org",
          themeColor: "#123456",
          logoObjectKey: null,
          selectedLanguages: ["en"],
          defaultLanguage: "en",
          enablePullToRefresh: false,
          enableBackToTop: false,
          captchaId: challenge.id,
          captchaAnswer: challenge.answer,
        },
      });
    }),
  );
  const acceptedPins = [];
  for (const result of results) {
    if (result.response.status === 201) {
      assert.match(result.data.pin, /^[A-Za-z0-9_~-]{6}$/);
      acceptedPins.push(result.data.pin);
      pins.push(result.data.pin);
      continue;
    }
    assert.equal(
      result.response.status,
      507,
      `concurrent requests should either be accepted or safely rejected while storage is busy: ${JSON.stringify(result.data)}`,
    );
    assert.match(result.data.message, /storage/i);
  }
  assert.ok(acceptedPins.length > 0, "at least one simultaneous request should complete");
  assert.equal(
    new Set(acceptedPins).size,
    acceptedPins.length,
    "simultaneous successful requests must never share a customer PIN",
  );
  const [savedRequests, afterReservations] = await Promise.all([
    pool.query(
      "SELECT pin FROM web2app_app_requests WHERE app_name LIKE 'Parallel %'",
    ),
    pool.query("SELECT COUNT(*)::int AS count FROM web2app_request_pin_registry"),
  ]);
  assert.equal(savedRequests.rowCount, acceptedPins.length);
  assert.equal(
    afterReservations.rows[0].count - beforeReservations.rows[0].count,
    results.length,
    "each attempted request must permanently reserve exactly one keyed PIN without leaving failed app rows",
  );
  const reservations = await pool.query(
    "SELECT pin_hash FROM web2app_request_pin_registry WHERE pin_hash = ANY($1::text[])",
    [acceptedPins.map(requestPinHash)],
  );
  assert.equal(reservations.rowCount, acceptedPins.length);
}

async function runPlayStoreProfileRetentionPath() {
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  const created = await createAppRequest(ip, "Retained Play Store profile");
  const unselectedIp = `198.51.100.${nextIp++}`;
  clientIps.push(unselectedIp);
  trackRateLimitKeys(unselectedIp);
  const unselected = await createAppRequest(unselectedIp, "Unselected app profile");
  await pool.query(
    "UPDATE web2app_app_requests SET status = 'failed' WHERE pin = $1",
    [unselected.pin],
  );
  const session = await accessPin(ip, created.pin);
  assert.equal(session.response.status, 200, "the customer PIN should work before expiry");
  const logoObjectKey = `${randomUUID()}.png`;
  const packageObjectKey = `${randomUUID()}.zip`;
  const logoBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const packageBytes = Buffer.from("PK\u0003\u0004 Play Store package fixture");
  s3Objects.set(logoObjectKey, { bytes: logoBytes, contentType: "image/png" });
  s3Objects.set(created.apkObjectKey, {
    bytes: Buffer.from("expired customer APK"),
    contentType: "application/vnd.android.package-archive",
  });
  s3Objects.set(packageObjectKey, {
    bytes: packageBytes,
    contentType: "application/zip",
  });
  objectKeys.add(logoObjectKey);
  objectKeys.add(packageObjectKey);
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'ready',
            expires_at = NOW() - INTERVAL '1 second',
            play_store_profile_expires_at = NOW() + INTERVAL '2 days',
            logo_object_key = $2,
            apk_object_key = $3,
            play_store_status = 'ready',
            play_store_package_object_key = $4
      WHERE pin = $1`,
    [created.pin, logoObjectKey, created.apkObjectKey, packageObjectKey],
  );

  const { cleanupExpiredRequests } = await import(
    `${pathToFileURL(new URL("../dist/expiry-cleanup.mjs", import.meta.url).pathname)}?retention-test=${randomUUID()}`
  );
  const cleanupResult = await cleanupExpiredRequests();
  assert.equal(cleanupResult.skipped, false);
  const retained = await pool.query(
    `SELECT expires_at, play_store_profile_expires_at, logo_object_key,
            apk_object_key, play_store_package_object_key, play_store_status
       FROM web2app_app_requests WHERE pin = $1`,
    [created.pin],
  );
  assert.equal(retained.rowCount, 1, "the app profile should remain during its 14-day admin window");
  assert.equal(retained.rows[0].logo_object_key, logoObjectKey);
  assert.equal(retained.rows[0].apk_object_key, null, "expired customer APK should be removed");
  assert.equal(retained.rows[0].play_store_package_object_key, packageObjectKey);
  assert.equal(retained.rows[0].play_store_status, "ready");
  assert.equal(s3Objects.has(created.apkObjectKey), false);
  assert.equal(s3Objects.has(logoObjectKey), true);
  assert.equal(s3Objects.has(packageObjectKey), true);
  const expiredAppList = await requestJson(
    `/api/admin/apps?page=1&pageSize=100&status=expired&pin=${created.pin}`,
    { ip, cookie: adminCookie },
  );
  assert.equal(expiredAppList.response.status, 200);
  const expiredApp = expiredAppList.data.items.find((item) => item.pin === created.pin);
  assert.equal(expiredApp.status, "expired", "admin status reflects expired customer access");
  assert.equal(
    new Date(expiredApp.profileExpiresAt).getTime(),
    new Date(retained.rows[0].play_store_profile_expires_at).getTime(),
  );
  const packageList = await requestJson(
    "/api/admin/playstore-requests?page=1&pageSize=100",
    { ip, cookie: adminCookie },
  );
  assert.equal(packageList.response.status, 200);
  assert.ok(packageList.data.items.some((item) => item.pin === created.pin));
  assert.ok(
    !packageList.data.items.some((item) => item.pin === unselected.pin),
    "unselected app requests must stay out of Play Store packages",
  );
  const expiredAccess = await accessPin(ip, created.pin);
  assert.equal(expiredAccess.response.status, 410, "customer access must expire independently");

  await pool.query(
    "DELETE FROM web2app_app_requests WHERE pin = ANY($1::text[])",
    [[created.pin, unselected.pin]],
  );
  s3Objects.delete(logoObjectKey);
  s3Objects.delete(packageObjectKey);
}

async function runPlayStoreRegenerationPreflightPath() {
  const missingIp = `198.51.100.${nextIp++}`;
  clientIps.push(missingIp);
  trackRateLimitKeys(missingIp);
  const missing = await createAppRequest(missingIp, "Missing Play Store signing source");
  const missingApplicationId =
    `com.webtoappcloud.test${randomUUID().replace(/-/g, "").slice(0, 8)}`;
  const missingObjectKey = `${randomUUID()}.zip`;
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'ready',
            expires_at = NOW() - INTERVAL '1 second',
            play_store_profile_expires_at = NOW() + INTERVAL '3 days',
            play_store_status = 'ready',
            play_store_application_id = $2,
            play_store_version_name = '1.0.0',
            play_store_version_code = 1,
            play_store_package_generated_at = NOW() - INTERVAL '4 days',
            play_store_package_object_key = $3
      WHERE pin = $1`,
    [missing.pin, missingApplicationId, missingObjectKey],
  );
  const dispatchCountBeforeMissingSource = globalThis.__capturedDispatches.length;
  const missingSource = await requestJson(
    `/api/admin/playstore-requests/${missing.pin}/generate`,
    {
      method: "POST",
      body: {
        applicationId: missingApplicationId,
        versionName: "1.0.1",
      },
      ip: missingIp,
      cookie: adminCookie,
    },
  );
  assert.equal(missingSource.response.status, 409);
  assert.match(missingSource.data.message, /No package build was started/);
  const missingProfile = await pool.query(
    `SELECT play_store_profile_expires_at
       FROM web2app_app_requests
      WHERE pin = $1`,
    [missing.pin],
  );
  assert.ok(
    new Date(missingProfile.rows[0].play_store_profile_expires_at).getTime() <
      Date.now() + 13 * 24 * 60 * 60 * 1000,
    "a failed preflight must not extend profile retention",
  );
  assert.equal(
    globalThis.__capturedDispatches.length,
    dispatchCountBeforeMissingSource,
    "missing signing files must be detected before dispatching a long build",
  );

  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  const created = await createAppRequest(ip, "Play Store regeneration renewal");
  const applicationId =
    `com.webtoappcloud.test${randomUUID().replace(/-/g, "").slice(0, 8)}`;
  const packageObjectKey = `${randomUUID()}.zip`;
  s3Objects.set(packageObjectKey, {
    bytes: Buffer.from("PK\u0003\u0004 previous Play Store package"),
    contentType: "application/zip",
  });
  objectKeys.add(packageObjectKey);
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'ready',
            expires_at = NOW() - INTERVAL '1 second',
            play_store_profile_expires_at = NOW() + INTERVAL '30 seconds',
            play_store_status = 'ready',
            play_store_application_id = $2,
            play_store_version_name = '1.0.0',
            play_store_version_code = 1,
            play_store_package_generated_at = NOW() - INTERVAL '4 days',
            play_store_package_object_key = $3
      WHERE pin = $1`,
    [created.pin, applicationId, packageObjectKey],
  );

  try {
    const dispatchCountBeforeRenewal = globalThis.__capturedDispatches.length;
    const regenerated = await requestJson(
      `/api/admin/playstore-requests/${created.pin}/generate`,
      {
        method: "POST",
        body: { applicationId, versionName: "1.0.1" },
        ip,
        cookie: adminCookie,
      },
    );
    assert.equal(regenerated.response.status, 200);
    assert.equal(regenerated.data.packageStatus, "building");
    assert.ok(
      new Date(regenerated.data.profileExpiresAt).getTime() >
        Date.now() + 13 * 24 * 60 * 60 * 1000,
      "starting a package build should renew profile retention for 14 days",
    );
    const saved = await pool.query(
      `SELECT play_store_profile_expires_at, play_store_status,
              play_store_package_object_key, play_store_signing_vault_upload_object_key
         FROM web2app_app_requests
        WHERE pin = $1`,
      [created.pin],
    );
    assert.equal(saved.rows[0].play_store_status, "building");
    assert.ok(
      new Date(saved.rows[0].play_store_profile_expires_at).getTime() >
        Date.now() + 13 * 24 * 60 * 60 * 1000,
    );
    assert.equal(
      globalThis.__capturedDispatches.length,
      dispatchCountBeforeRenewal + 1,
      "a verified signing source should dispatch one Play Store build",
    );
    assert.equal(
      globalThis.__capturedDispatches.at(-1).event_type,
      "web2app_playstore",
    );

    const playStoreDispatch = globalThis.__capturedDispatches.at(-1);
    const vaultUploadUrl = new URL(
      playStoreDispatch.client_payload.callbacks.signingVaultUploadUrl,
    );
    const vaultBytes = Buffer.from("PK\u0003\u0004small signing vault fixture");
    const vaultUpload = await fetch(
      new URL(`${vaultUploadUrl.pathname}${vaultUploadUrl.search}`, apiOrigin),
      {
        method: "PUT",
        headers: {
          "content-type": "application/zip",
          "content-length": String(vaultBytes.length),
          "x-forwarded-for": ip,
        },
        body: vaultBytes,
      },
    );
    assert.equal(
      vaultUpload.status,
      200,
      "a small signing-key recovery ZIP should be accepted below its reserved maximum size",
    );
    const savedVaultTicket = await pool.query(
      `SELECT size_bytes
         FROM web2app_upload_tickets
        WHERE object_key = (
          SELECT play_store_signing_vault_upload_object_key
            FROM web2app_app_requests
           WHERE pin = $1
        )`,
      [created.pin],
    );
    assert.equal(Number(savedVaultTicket.rows[0]?.size_bytes), vaultBytes.length);

    // Model a first-time package build, which has no previous application ID to restore.
    await pool.query(
      `UPDATE web2app_app_requests
          SET play_store_previous_application_id = NULL,
              play_store_previous_package_object_key = NULL
        WHERE pin = $1`,
      [created.pin],
    );
    const failedBuild = await requestJson(
      callbackPath(playStoreDispatch.client_payload.callbacks.failedUrl),
      {
        method: "POST",
        ip,
        body: {
          errorMessage:
            "Play Store package preparation failed during signing key vault upload. Check the private Actions run.",
        },
      },
    );
    assert.equal(failedBuild.response.status, 200);
    const failedBuildState = await pool.query(
      `SELECT play_store_application_id, play_store_status, play_store_package_error
         FROM web2app_app_requests
        WHERE pin = $1`,
      [created.pin],
    );
    assert.equal(
      failedBuildState.rows[0]?.play_store_application_id,
      applicationId,
      "a failed first package build must keep the submitted package name",
    );
    assert.equal(failedBuildState.rows[0]?.play_store_status, "failed");
    assert.match(
      failedBuildState.rows[0]?.play_store_package_error ?? "",
      /signing key vault upload/i,
    );
  } finally {
    const generatedObjects = await pool.query(
      `SELECT play_store_package_object_key,
              play_store_signing_vault_upload_object_key
         FROM web2app_app_requests
        WHERE pin = $1`,
      [created.pin],
    );
    for (const key of [
      generatedObjects.rows[0]?.play_store_package_object_key,
      generatedObjects.rows[0]?.play_store_signing_vault_upload_object_key,
    ]) {
      if (key) objectKeys.add(key);
    }
    await pool.query(
      "DELETE FROM web2app_play_store_package_names WHERE application_id = $1",
      [applicationId],
    );
    await pool.query(
      "DELETE FROM web2app_play_store_package_versions WHERE application_id = $1",
      [applicationId],
    );
  }
}

async function runPlayStorePackageExpiryPath() {
  const olderIp = `198.51.100.${nextIp++}`;
  const recentDownloadIp = `198.51.100.${nextIp++}`;
  clientIps.push(olderIp, recentDownloadIp);
  trackRateLimitKeys(olderIp);
  trackRateLimitKeys(recentDownloadIp);
  const notDownloaded = await createAppRequest(olderIp, "Undownloaded package");
  const downloaded = await createAppRequest(recentDownloadIp, "Downloaded package");
  const notDownloadedKey = `${randomUUID()}.zip`;
  const downloadedKey = `${randomUUID()}.zip`;
  for (const key of [notDownloadedKey, downloadedKey]) {
    s3Objects.set(key, { bytes: Buffer.from("zip fixture"), contentType: "application/zip" });
    objectKeys.add(key);
  }
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'ready',
            play_store_profile_expires_at = NOW() + INTERVAL '10 days',
            play_store_status = 'ready',
            play_store_package_object_key = $2,
            play_store_package_generated_at = NOW() - INTERVAL '4 days',
            play_store_package_first_download_at = NULL
      WHERE pin = $1`,
    [notDownloaded.pin, notDownloadedKey],
  );
  await pool.query(
    `UPDATE web2app_app_requests
        SET status = 'ready',
            play_store_profile_expires_at = NOW() + INTERVAL '10 days',
            play_store_status = 'ready',
            play_store_package_object_key = $2,
            play_store_package_generated_at = NOW() - INTERVAL '1 day',
            play_store_package_first_download_at = NOW() - INTERVAL '3 hours'
      WHERE pin = $1`,
    [downloaded.pin, downloadedKey],
  );

  const { cleanupExpiredRequests } = await import(
    `${pathToFileURL(new URL("../dist/expiry-cleanup.mjs", import.meta.url).pathname)}?package-expiry-test=${randomUUID()}`
  );
  await cleanupExpiredRequests();
  const expired = await pool.query(
    `SELECT pin, play_store_status, play_store_package_object_key
       FROM web2app_app_requests
      WHERE pin = ANY($1::text[])
      ORDER BY pin`,
    [[notDownloaded.pin, downloaded.pin]],
  );
  assert.equal(expired.rowCount, 2);
  for (const row of expired.rows) {
    assert.equal(row.play_store_status, "expired");
    assert.equal(row.play_store_package_object_key, null);
  }
  assert.equal(s3Objects.has(notDownloadedKey), false, "an undownloaded ZIP expires after three days");
  assert.equal(s3Objects.has(downloadedKey), false, "a ZIP expires two hours after its first download");

  await pool.query(
    "DELETE FROM web2app_app_requests WHERE pin = ANY($1::text[])",
    [[notDownloaded.pin, downloaded.pin]],
  );
  s3Objects.delete(notDownloadedKey);
  s3Objects.delete(downloadedKey);
}

async function runAdminAppsSearchPath(ip) {
  async function insertFixture(secondsAgo) {
    let pin;
    while (!pin) {
      const candidate = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
      const existing = await pool.query(
        "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
        [candidate],
      );
      if (!existing.rowCount) pin = candidate;
    }
    await pool.query(
      `INSERT INTO web2app_app_requests
        (pin, app_name, website_url, theme_color, selected_languages, default_language, created_at, expires_at)
       VALUES ($1, $2, 'https://example.org', '#123456', '["en"]'::jsonb, 'en',
               NOW() - ($3::int * INTERVAL '1 second'), NOW() + INTERVAL '73 hours')`,
      [pin, `Admin search fixture ${pin}`, secondsAgo],
    );
    pins.push(pin);
    return pin;
  }

  const pinOnNextPage = await insertFixture(60);
  for (let secondsAgo = 10; secondsAgo >= 1; secondsAgo -= 1) {
    await insertFixture(secondsAgo);
  }

  const pageOne = await requestJson("/api/admin/apps?page=1&pageSize=10", {
    ip,
    cookie: adminCookie,
  });
  assert.equal(pageOne.response.status, 200, JSON.stringify(pageOne.data));
  assert.equal(pageOne.data.items.length, 10);
  assert.ok(
    !pageOne.data.items.some((app) => app.pin === pinOnNextPage),
    "the older fixture should fall beyond the first page",
  );
  assert.ok(
    pageOne.data.items.every(
      (app, index, items) =>
        index === 0 ||
        Date.parse(items[index - 1].createdAt) >= Date.parse(app.createdAt),
    ),
    "admin app requests should be sorted newest first",
  );

  const searched = await requestJson(
    `/api/admin/apps?page=1&pageSize=10&pin=${pinOnNextPage}`,
    { ip, cookie: adminCookie },
  );
  assert.equal(searched.response.status, 200);
  assert.equal(searched.data.total, 1);
  assert.deepEqual(
    searched.data.items.map((app) => app.pin),
    [pinOnNextPage],
    "PIN search should find the request even when it is beyond the unfiltered first page",
  );

  const queuePageOne = await requestJson(
    "/api/admin/apps?page=1&pageSize=10&queueOnly=true",
    { ip, cookie: adminCookie },
  );
  const queuePageTwo = await requestJson(
    "/api/admin/apps?page=2&pageSize=10&queueOnly=true",
    { ip, cookie: adminCookie },
  );
  assert.equal(queuePageOne.response.status, 200);
  assert.equal(queuePageOne.data.items.length, 10);
  assert.ok(queuePageOne.data.total >= 11);
  assert.ok(
    queuePageOne.data.items.every(
      (app, index, items) =>
        app.queueNumber >= 1 &&
        (index === 0 || items[index - 1].queueNumber < app.queueNumber),
    ),
    `the queue should be paginated in ascending FIFO order: ${JSON.stringify(
      queuePageOne.data.items.map(({ pin, status, createdAt, queueNumber }) => ({
        pin,
        status,
        createdAt,
        queueNumber,
      })),
    )}`,
  );
  assert.ok(queuePageTwo.data.items.length > 0);
  assert.ok(
    queuePageOne.data.items.at(-1).queueNumber <
      queuePageTwo.data.items[0].queueNumber,
    "the queue number should continue across pages",
  );
  const allQueueItems = await requestJson(
    "/api/admin/apps?page=1&pageSize=100&queueOnly=true",
    { ip, cookie: adminCookie },
  );
  const pinSearchedInQueue = await requestJson(
    `/api/admin/apps?page=1&pageSize=10&queueOnly=true&pin=${pinOnNextPage}`,
    { ip, cookie: adminCookie },
  );
  assert.equal(pinSearchedInQueue.data.total, 1);
  assert.equal(
    pinSearchedInQueue.data.items[0].queueNumber,
    allQueueItems.data.items.find((app) => app.pin === pinOnNextPage)?.queueNumber,
    "PIN search should retain the request's global queue number",
  );
}

async function runAdminDeletePath(unrelatedPin) {
  const originalDriver = process.env.FILE_STORAGE_DRIVER;
  const originalR2Values = new Map(R2_ENV_KEYS.map((key) => [key, process.env[key]]));
  process.env.FILE_STORAGE_DRIVER = "s3";
  for (const key of R2_ENV_KEYS) delete process.env[key];
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  let pin;
  while (!pin) {
    const candidate = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
    const existing = await pool.query(
      "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
      [candidate],
    );
    if (!existing.rowCount) pin = candidate;
  }
  const objectKeysForRequest = [
    `${randomUUID()}.png`,
    `${randomUUID()}.apk`,
    `${randomUUID()}.apk`,
    `${randomUUID()}.zip`,
  ];
  const [logoKey, apkKey, uploadKey, packageKey] = objectKeysForRequest;
  const insert = await pool.query(
    `INSERT INTO web2app_app_requests
      (pin, app_name, website_url, theme_color, selected_languages, default_language,
       status, is_unlocked, github_artifact_id, github_run_id, logo_object_key,
       apk_object_key, build_upload_object_key, play_store_status,
       play_store_package_object_key, expires_at, play_store_profile_expires_at)
     VALUES ($1, 'Permanent deletion fixture', 'https://example.org', '#123456',
       '["en"]'::jsonb, 'en', 'ready', TRUE, '9000001', '9000002',
       $2, $3, $4, 'ready', $5, NOW() + INTERVAL '3 days', NOW() + INTERVAL '14 days')
     RETURNING id`,
    [pin, logoKey, apkKey, uploadKey, packageKey],
  );
  const requestId = insert.rows[0].id;
  for (const [index, key] of objectKeysForRequest.entries()) {
    const contentType = index === 0 ? "image/png" : index === 3 ? "application/zip" : APK_MIME;
    s3Objects.set(key, {
      bytes: index === 1 ? APK_BYTES : Buffer.from(`related-file-${index}`),
      contentType,
    });
    objectKeys.add(key);
    await pool.query(
      `INSERT INTO web2app_upload_tickets
        (token_hash, object_key, content_type, size_bytes, purpose, uploaded_at, expires_at)
       VALUES ($1, $2, $3, 64, $4, NOW(), NOW() + INTERVAL '1 day')`,
      [
        keyedDigest(randomUUID()),
        key,
        contentType,
        index === 0 ? "app_logo" : index === 3 ? "play_store_package" : "apk_build",
      ],
    );
  }
  await pool.query(
    `INSERT INTO system_logs (level, message, meta)
     VALUES ('error', 'Request-specific test log', $1::jsonb)`,
    [JSON.stringify({ appRequestId: String(requestId) })],
  );
  const pinAccess = await accessPin(ip, pin);
  assert.equal(pinAccess.response.status, 200);
  const appCookie = pinAccess.response.headers
    .getSetCookie()
    .find((value) => value.startsWith("web2app_app_session="))
    ?.split(";")[0];
  assert.ok(appCookie);
  const unauthorizedDelete = await requestJson(`/api/admin/apps/${pin}`, {
    method: "DELETE",
    ip,
  });
  assert.equal(unauthorizedDelete.response.status, 401, "permanent deletion must require an admin session");

  try {
    const deletion = await requestJson(`/api/admin/apps/${pin}`, {
      method: "DELETE",
      ip,
      cookie: adminCookie,
    });
    assert.equal(deletion.response.status, 200, JSON.stringify(deletion.data));
    assert.deepEqual(deletion.data, { success: true });
    const deletedRows = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM web2app_app_requests WHERE id = $1) AS requests,
         (SELECT COUNT(*) FROM web2app_app_sessions WHERE app_request_id = $1) AS sessions,
         (SELECT COUNT(*) FROM web2app_upload_tickets WHERE object_key = ANY($2::text[])) AS tickets,
         (SELECT COUNT(*) FROM system_logs WHERE meta->>'appRequestId' = $1::text) AS logs`,
      [requestId, objectKeysForRequest],
    );
    assert.equal(Number(deletedRows.rows[0].requests), 0, "the request and PIN should be deleted");
    assert.equal(Number(deletedRows.rows[0].sessions), 0, "PIN sessions should be deleted");
    assert.equal(Number(deletedRows.rows[0].tickets), 0, "linked upload ticket records should be deleted");
    assert.equal(Number(deletedRows.rows[0].logs), 0, "request-specific error logs should be deleted");
    for (const key of objectKeysForRequest) {
      assert.equal(s3Objects.has(key), false, `linked stored object ${key} should be deleted`);
    }
    assert.ok(
      globalThis.__deletedGithubArtifacts.some(({ url }) =>
        url.endsWith("/actions/artifacts/9000001"),
      ),
      "the associated GitHub Actions APK artifact should be deleted",
    );
    const deletedPinSession = await requestJson("/api/apps/current", {
      ip,
      cookie: appCookie,
    });
    assert.equal(deletedPinSession.response.status, 401, "deletion should revoke all existing PIN sessions");
    const unrelatedRequest = await pool.query(
      "SELECT 1 FROM web2app_app_requests WHERE pin = $1",
      [unrelatedPin],
    );
    assert.equal(unrelatedRequest.rowCount, 1, "deleting one app must leave unrelated requests untouched");
  } finally {
    process.env.FILE_STORAGE_DRIVER = originalDriver;
    for (const [key, value] of originalR2Values) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

async function runAdminPaymentQrUploadPath() {
  process.env.FILE_STORAGE_DRIVER = "local";
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  assert.ok(adminCookie, "admin login should be established before payment QR upload");

  const qrBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/J5cAAAAASUVORK5CYII=",
    "base64",
  );
  const ticket = await requestJson("/api/uploads/request-url", {
    method: "POST",
    ip,
    cookie: adminCookie,
    body: {
      fileName: "integration-payment-qr.png",
      contentType: "image/png",
      sizeBytes: qrBytes.length,
      purpose: "payment_qr",
    },
  });
  assert.equal(ticket.response.status, 200, "an authenticated admin should upload a payment QR without a separate CAPTCHA");
  objectKeys.add(ticket.data.objectKey);

  const signedUploadUrl = new URL(ticket.data.uploadUrl, apiOrigin);
  const uploaded = await fetch(
    new URL(`${signedUploadUrl.pathname}${signedUploadUrl.search}`, apiOrigin),
    {
      method: "PUT",
      headers: { "content-type": "image/png", "x-forwarded-for": ip },
      body: qrBytes,
    },
  );
  assert.equal(uploaded.status, 200, "the payment QR image should upload before the form is saved");

  const saved = await requestJson("/api/admin/payment-methods", {
    method: "POST",
    ip,
    cookie: adminCookie,
    body: {
      currencyName: "Integration QR",
      extraDetails: "Integration test payment method",
      qrObjectKey: ticket.data.objectKey,
      isActive: true,
    },
  });
  assert.equal(saved.response.status, 201, "submitting the form should save the uploaded QR reference");
  const listed = await requestJson("/api/admin/payment-methods", {
    ip,
    cookie: adminCookie,
  });
  assert.ok(
    listed.data.some((method) => method.id === saved.data.id && method.qrObjectKey === ticket.data.objectKey),
    "the saved payment method should point to its uploaded image",
  );
  const removed = await requestJson(`/api/admin/payment-methods/${saved.data.id}`, {
    method: "DELETE",
    ip,
    cookie: adminCookie,
  });
  assert.equal(removed.response.status, 200, "the test payment method should be removed cleanly");
}

async function runFailedBuildPath() {
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  const created = await createAppRequest(ip, "Failed integration build");
  const failed = await requestJson(callbackPath(created.payload.callbacks.failedUrl), {
    method: "POST",
    ip,
    body: { errorMessage: "The Android build failed. Review the GitHub Actions run for details." },
  });
  assert.equal(failed.response.status, 200);

  const access = await accessPin(ip, created.pin);
  assert.equal(access.response.status, 200);
  assert.equal(access.data.status, "failed");
  assert.match(access.data.errorMessage, /Android build failed/i);

  const failedRequest = await pool.query(
    `SELECT id, app_name, website_url, created_at, expires_at,
            failed_data_expires_at,
            build_queue_entered_at, build_upload_object_key
       FROM web2app_app_requests
      WHERE pin = $1`,
    [created.pin],
  );
  const failedRow = failedRequest.rows[0];
  assert.ok(failedRow);
  assert.ok(
    Date.parse(failedRow.failed_data_expires_at) > Date.now(),
    "a failed build should receive a future cleanup deadline",
  );
  const failedAdminList = await requestJson(
    `/api/admin/apps?page=1&pageSize=10&pin=${created.pin}`,
    { ip, cookie: adminCookie },
  );
  assert.equal(failedAdminList.response.status, 200);
  assert.match(
    failedAdminList.data.items[0].buildError,
    /Android build failed/i,
    "admins should see the saved build failure reason",
  );

  const restarted = await requestJson(
    `/api/admin/apps/${created.pin}/restart`,
    { method: "POST", ip, cookie: adminCookie },
  );
  assert.equal(restarted.response.status, 200, JSON.stringify(restarted.data));
  assert.deepEqual(restarted.data, { success: true });
  const restartedRetention = await pool.query(
    "SELECT failed_data_expires_at FROM web2app_app_requests WHERE pin = $1",
    [created.pin],
  );
  assert.equal(
    restartedRetention.rows[0]?.failed_data_expires_at,
    null,
    "an admin restart should clear the failure cleanup deadline",
  );

  let attempts = globalThis.__capturedDispatches
    ?.filter((entry) => entry.client_payload?.pin === created.pin) ?? [];
  for (let attempt = 0; attempts.length < 2 && attempt < 40; attempt += 1) {
    if (attempt >= 40) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
    attempts = globalThis.__capturedDispatches
      ?.filter((entry) => entry.client_payload?.pin === created.pin) ?? [];
  }
  const retryDispatch = attempts.at(-1);
  assert.ok(retryDispatch, "admin restart should dispatch a new GitHub APK workflow");
  assert.equal(attempts.length, 2, "the same request should be dispatched only once more");
  assert.equal(retryDispatch.client_payload.app.appName, "Failed integration build");
  assert.equal(retryDispatch.client_payload.app.websiteUrl, "https://example.org");
  assert.ok(
    Date.parse(retryDispatch.client_payload.buildRequestedAt) >
      new Date(failedRow.build_queue_entered_at).getTime(),
    "the retry should use a fresh queue-entered timestamp",
  );

  const requeuedRequest = await pool.query(
    `SELECT status, app_name, website_url, created_at, expires_at,
            build_queue_entered_at, build_upload_object_key, build_error
       FROM web2app_app_requests
      WHERE pin = $1`,
    [created.pin],
  );
  const requeuedRow = requeuedRequest.rows[0];
  assert.equal(requeuedRow.status, "queued");
  assert.equal(requeuedRow.app_name, failedRow.app_name);
  assert.equal(requeuedRow.website_url, failedRow.website_url);
  assert.equal(
    new Date(requeuedRow.created_at).getTime(),
    new Date(failedRow.created_at).getTime(),
    "restarting should preserve the original request date",
  );
  assert.equal(
    new Date(requeuedRow.expires_at).getTime(),
    new Date(failedRow.expires_at).getTime(),
    "restarting should not silently extend the PIN expiry",
  );
  assert.ok(
    new Date(requeuedRow.build_queue_entered_at) >
      new Date(failedRow.build_queue_entered_at),
    "restarted requests should rejoin the queue at the back",
  );
  assert.ok(requeuedRow.build_upload_object_key);
  assert.notEqual(
    requeuedRow.build_upload_object_key,
    failedRow.build_upload_object_key,
    "the new attempt should have a fresh APK upload reservation",
  );
  assert.equal(requeuedRow.build_error, null);
  objectKeys.add(requeuedRow.build_upload_object_key);
  const retryTicket = await pool.query(
    `SELECT token_hash
       FROM web2app_upload_tickets
      WHERE object_key = $1 AND purpose = 'apk_build'`,
    [requeuedRow.build_upload_object_key],
  );
  assert.equal(retryTicket.rowCount, 1, "the new attempt should have its own upload ticket");

  const duplicateRestart = await requestJson(
    `/api/admin/apps/${created.pin}/restart`,
    { method: "POST", ip, cookie: adminCookie },
  );
  assert.equal(
    duplicateRestart.response.status,
    409,
    "an active retry must not be dispatched a second time",
  );
  await pool.query(
    "UPDATE web2app_app_requests SET status = 'failed' WHERE pin = $1",
    [created.pin],
  );
}

async function runRejectedUploadPath(driver) {
  process.env.FILE_STORAGE_DRIVER = driver;
  const ip = `198.51.100.${nextIp++}`;
  clientIps.push(ip);
  trackRateLimitKeys(ip);
  const created = await createAppRequest(ip, `Rejected ${driver} APK`);
  const invalidBytes = Buffer.from("not an APK");
  const uploadUrl = new URL(created.payload.callbacks.artifactUploadUrl);
  let uploadResponse;
  if (driver === "local") {
    uploadResponse = await fetch(new URL(`${uploadUrl.pathname}${uploadUrl.search}`, apiOrigin), {
      method: "PUT",
      headers: { "content-type": APK_MIME, "content-length": String(invalidBytes.length) },
      body: invalidBytes,
    });
    assert.equal(uploadResponse.status, 400);
    assert.match((await uploadResponse.json()).message, /invalid|could not be stored/i);
  } else {
    uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "content-type": APK_MIME },
      body: invalidBytes,
    });
    assert.equal(uploadResponse.status, 200, "S3 accepts the signed upload before callback verification");
    const rejected = await requestJson(callbackPath(created.payload.callbacks.completeUrl), {
      method: "POST",
      ip,
    });
    assert.equal(rejected.response.status, 409);
    assert.equal(rejected.data.message, "The uploaded APK could not be verified.");
  }
  await pool.query(
    "UPDATE web2app_app_requests SET status = 'failed' WHERE pin = $1",
    [created.pin],
  );
}

async function startS3Stub() {
  s3Server = createHttpServer(async (request, response) => {
    const requestUrl = new URL(request.url, s3Origin);
    const key = decodeURIComponent(requestUrl.pathname.split("/").at(-1));
    if (request.method === "GET" && requestUrl.searchParams.get("list-type") === "2") {
      const prefix = requestUrl.searchParams.get("prefix") ?? "";
      const matchingObjects = [...s3Objects.entries()].filter(([objectKey]) =>
        objectKey.startsWith(prefix),
      );
      const escapeXml = (value) =>
        value.replace(/[<>&'"]/g, (character) => ({
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          "'": "&apos;",
          '"': "&quot;",
        })[character]);
      const contents = matchingObjects.map(([objectKey, object]) =>
        `<Contents><Key>${escapeXml(objectKey)}</Key><LastModified>2026-01-01T00:00:00.000Z</LastModified><ETag>"fixture"</ETag><Size>${object.bytes.length}</Size><StorageClass>STANDARD</StorageClass></Contents>`,
      ).join("");
      response.writeHead(200, { "content-type": "application/xml" }).end(
        `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>web2app-integration-test</Name><Prefix>${escapeXml(prefix)}</Prefix><KeyCount>${matchingObjects.length}</KeyCount><MaxKeys>1000</MaxKeys><IsTruncated>false</IsTruncated>${contents}</ListBucketResult>`,
      );
      return;
    }
    if (request.method === "PUT") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      s3Objects.set(key, {
        bytes: Buffer.concat(chunks),
        contentType: request.headers["content-type"] ?? "application/octet-stream",
      });
      response.writeHead(200).end();
      return;
    }
    if (request.method === "DELETE") {
      s3Objects.delete(key);
      response.writeHead(204).end();
      return;
    }
    if (
      ["GET", "HEAD"].includes(request.method) &&
      unavailableS3Keys.has(key)
    ) {
      response.writeHead(503, { "content-type": "application/xml" }).end(
        "<Error><Code>ServiceUnavailable</Code><Message>Temporary outage</Message></Error>",
      );
      return;
    }
    const object = s3Objects.get(key);
    if (!object) {
      response.writeHead(404).end();
      return;
    }
    if (request.method === "HEAD") {
      response.writeHead(200, {
        "content-length": object.bytes.length,
        "content-type": object.contentType,
      }).end();
      return;
    }
    if (request.method === "GET") {
      const range = request.headers.range;
      const bytes = range ? object.bytes.subarray(0, 16) : object.bytes;
      response.writeHead(200, {
        "content-length": bytes.length,
        "content-type": object.contentType,
      }).end(bytes);
      return;
    }
    response.writeHead(405).end();
  });
  await new Promise((resolve) => s3Server.listen(0, "127.0.0.1", resolve));
  const address = s3Server.address();
  s3Origin = `http://127.0.0.1:${address.port}`;
}

async function cleanup() {
  originalFetch && (globalThis.fetch = originalFetch);
  stopApkBuildQueueWorker?.();
  for (const [key, value] of originalR2Environment) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  if (secondaryServer) await new Promise((resolve) => secondaryServer.close(resolve));
  if (s3Server) await new Promise((resolve) => s3Server.close(resolve));
  if (pool) {
    try {
      await pool.query("DELETE FROM web2app_upload_tickets WHERE object_key = ANY($1::text[])", [
        [...objectKeys],
      ]);
      await pool.query("DELETE FROM web2app_captcha_challenges WHERE id = ANY($1::text[])", [
        captchaIds,
      ]);
      await pool.query("DELETE FROM web2app_rate_limits WHERE key_hash = ANY($1::text[])", [
        [...rateLimitKeys],
      ]);
      await pool.query(
        "DELETE FROM web2app_visitor_analytics WHERE ip_hash = ANY($1::text[])",
        [clientIps.map((ip) => keyedDigest(`visitor:${ip}`))],
      );
      await pool.query(
        "DELETE FROM web2app_customer_reviews WHERE pin_hash = ANY($1::text[])",
        [[...reviewFixtureHashes, ...pins.map(requestPinHash)]],
      );
      await pool.query(
        "DELETE FROM web2app_request_pin_registry WHERE pin_hash = ANY($1::text[])",
        [[...reviewFixtureHashes, ...pins.map(requestPinHash)]],
      );
      await pool.query("DELETE FROM web2app_app_requests WHERE pin = ANY($1::text[])", [pins]);
      await pool.query(
        "DELETE FROM web2app_admin_sessions WHERE token_hash = ANY($1::text[])",
        [[...adminSessionHashes]],
      );
      if (adminUsername) {
        await pool.query("DELETE FROM web2app_admin_users WHERE username = $1", [adminUsername]);
      }
      if (originalAdminTotpState) {
        await pool.query(
          `UPDATE web2app_admin_users
              SET totp_enabled = $1,
                  totp_secret_encrypted = $2,
                  totp_pending_secret_encrypted = $3,
                  totp_pending_expires_at = $4,
                  totp_last_counter = $5,
                  totp_recovery_code_hashes = $6
            WHERE id = $7`,
          [
            originalAdminTotpState.totp_enabled,
            originalAdminTotpState.totp_secret_encrypted,
            originalAdminTotpState.totp_pending_secret_encrypted,
            originalAdminTotpState.totp_pending_expires_at,
            originalAdminTotpState.totp_last_counter,
            originalAdminTotpState.totp_recovery_code_hashes,
            originalAdminTotpState.id,
          ],
        );
      }
    } finally {
      await pool.end();
    }
  }
  await rm(tempDirectory, { recursive: true, force: true });
}

after(cleanup);

test(
  "PIN request, CAPTCHA, build callback, uploads, global fee lock, and APK download",
  { skip: !TEST_DATABASE_URL && "Set TEST_DATABASE_URL to an isolated disposable PostgreSQL database." },
  async () => {
  for (const key of R2_ENV_KEYS) delete process.env[key];
  process.env.FILE_STORAGE_DRIVER = "local";
  process.env.S3_BUCKET = "web2app-integration-test";
  process.env.S3_ACCESS_KEY_ID = "integration-test-access-key";
  process.env.S3_SECRET_ACCESS_KEY = "integration-test-secret-key";
  process.env.S3_REGION = "us-east-1";
  process.env.S3_ENDPOINT = "http://127.0.0.1";
  process.env.S3_FORCE_PATH_STYLE = "true";
  process.env.LOG_LEVEL = "silent";

  process.env.DATABASE_URL = TEST_DATABASE_URL;
  const databaseUrl = new URL(TEST_DATABASE_URL);
  for (const option of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) {
    databaseUrl.searchParams.delete(option);
  }
  pool = new Pool({
    connectionString: databaseUrl.toString(),
    ssl: { rejectUnauthorized: false },
  });
  await pool.query("SELECT 1");
  const existingAdminTotp = await pool.query(
    `SELECT id, totp_enabled, totp_secret_encrypted,
            totp_pending_secret_encrypted, totp_pending_expires_at,
            totp_last_counter, totp_recovery_code_hashes
       FROM web2app_admin_users
      ORDER BY id
      LIMIT 1`,
  );
  originalAdminTotpState = existingAdminTotp.rows[0] ?? null;
  const workflow = await readFile(
    new URL("../../../.github/workflows/build.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /repository_dispatch:[\s\S]*?types:[\s\S]*?- web2app_build/);
  assert.match(
    workflow,
    /WEB2APP_BUILD_CONFIG="\$build_config" node artifacts\/mobile\/scripts\/apply-cloud-build-config\.mjs/,
  );
  assert.match(
    workflow,
    /client_payload\.callbacks\.artifactUploadUrl/,
  );
  assert.match(workflow, /client_payload\.callbacks\.completeUrl/);
  assert.match(workflow, /client_payload\.callbacks\.failedUrl/);
  assert.match(workflow, /client_payload\.callbacks\.startedUrl/);
  assert.match(workflow, /cancelled\(\)/);
  assert.match(
    workflow,
    /name: Upload APK[\s\S]*?if: github\.event_name == 'workflow_dispatch'/,
  );
  assert.match(workflow, /retention-days: 4/);
  assert.match(workflow, /name: Upload APK to the app request[\s\S]*?--upload-file "\$APK"[\s\S]*?"\$upload_url"/);
  assert.match(workflow, /name: Mark app request ready[\s\S]*?callbacks\.completeUrl/);
  assert.match(workflow, /name: Mark app request failed[\s\S]*?callbacks\.failedUrl/);
  assert.match(
    workflow,
    /name: Record customer build timing[\s\S]*?includes Actions queue[\s\S]*?GITHUB_STEP_SUMMARY/,
  );
  await startS3Stub();
  process.env.S3_ENDPOINT = s3Origin;

  await build({
    entryPoints: [
      new URL("../src/app.ts", import.meta.url).pathname,
      new URL("../src/lib/expiry-cleanup.ts", import.meta.url).pathname,
      new URL("../src/lib/github-artifacts.ts", import.meta.url).pathname,
      new URL("../src/lib/storage.ts", import.meta.url).pathname,
      new URL("../src/lib/apk-build-queue.ts", import.meta.url).pathname,
    ],
    outdir: new URL("../dist", import.meta.url).pathname,
    entryNames: "[name]",
    bundle: true,
    platform: "node",
    format: "esm",
    outExtension: { ".js": ".mjs" },
    external: ["*.node", "@aws-sdk/*"],
    banner: {
      js: `import { createRequire as __bannerCrReq } from 'node:module';
import __bannerPath from 'node:path';
import __bannerUrl from 'node:url';
globalThis.require = __bannerCrReq(import.meta.url);
globalThis.__filename = __bannerUrl.fileURLToPath(import.meta.url);
globalThis.__dirname = __bannerPath.dirname(globalThis.__filename);`,
    },
    plugins: [esbuildPluginPino({ transports: ["pino-pretty"] })],
  });
  const { default: app } = await import(
    `${pathToFileURL(new URL("../dist/app.mjs", import.meta.url).pathname)}?test=${randomUUID()}`
  );
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  apiOrigin = `http://127.0.0.1:${server.address().port}`;

  originalFetch = globalThis.fetch;
  globalThis.__capturedDispatches = [];
  globalThis.__deletedGithubArtifacts = [];
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" || input instanceof URL ? String(input) : input.url;
    if (url.startsWith("https://api.github.com/repos/")) {
      const method = init?.method ?? "GET";
      if (/\/actions\/artifacts\/\d+$/.test(url) && method === "DELETE") {
        globalThis.__deletedGithubArtifacts.push({ url, method });
        return new Response(null, { status: 204 });
      }
      if (url.includes("/actions/artifacts?") && method === "GET") {
        const artifactName = new URL(url).searchParams.get("name");
        return new Response(
          JSON.stringify({
            total_count: 1,
            artifacts: [{ id: 7_654_321, name: artifactName }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (method !== "POST" || !url.endsWith("/dispatches")) {
        return new Response(null, { status: 404 });
      }
      globalThis.__capturedDispatches.push(JSON.parse(init.body));
      return new Response(null, { status: 204 });
    }
    return originalFetch(input, init);
  };
  const {
    runApkBuildQueueOnce: runQueueOnce,
    startApkBuildQueueWorker,
  } = await import(
    `${pathToFileURL(new URL("../dist/apk-build-queue.mjs", import.meta.url).pathname)}?queue-test=${randomUUID()}`
  );
  runApkBuildQueueOnce = runQueueOnce;
  stopApkBuildQueueWorker = startApkBuildQueueWorker();
  stopApkBuildQueueWorker();

  try {
    await runLogoUploadPath("local");
    const s3LogoObjectKey = await runLogoUploadPath("s3");
    const localBuild = await runStorageHappyPath("local");
    await runDailyRequestLimitPath();
    await runAdminAppsSearchPath(localBuild.ip);
    await runAdminPaymentQrUploadPath();
    const s3Build = await runStorageHappyPath("s3");
    await runAdminDeletePath(localBuild.pin);
    await runPlayStoreProfileRetentionPath();
    await runPlayStoreRegenerationPreflightPath();
    await runPlayStorePackageExpiryPath();
    await runFailedBuildPath();
    await runRejectedUploadPath("local");
    await runRejectedUploadPath("s3");

    const { default: secondaryApp } = await import(
      `${pathToFileURL(new URL("../dist/app.mjs", import.meta.url).pathname)}?instance=${randomUUID()}`
    );
    secondaryServer = secondaryApp.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
      secondaryServer.once("listening", resolve);
      secondaryServer.once("error", reject);
    });
    const secondaryOrigin = `http://127.0.0.1:${secondaryServer.address().port}`;

    const logoFromSecondary = await fetch(
      new URL(`/api/files/${s3LogoObjectKey}`, secondaryOrigin),
    );
    assert.equal(logoFromSecondary.status, 200, "another API instance should read the stored logo");
    assert.equal(logoFromSecondary.headers.get("content-type"), "image/png");
    assert.deepEqual(
      Buffer.from(await logoFromSecondary.arrayBuffer()),
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/J5cAAAAASUVORK5CYII=",
        "base64",
      ),
    );

    const apkFromSecondary = await fetch(
      new URL("/api/apps/current/download", secondaryOrigin),
      {
        headers: {
          cookie: s3Build.appCookie,
          "x-forwarded-for": s3Build.ip,
        },
      },
    );
    assert.equal(apkFromSecondary.status, 200, "another API instance should read the completed APK");
    assert.deepEqual(Buffer.from(await apkFromSecondary.arrayBuffer()), APK_BYTES);

    const logout = await fetch(new URL("/api/apps/logout", secondaryOrigin), {
      method: "POST",
      headers: {
        cookie: s3Build.appCookie,
        "x-forwarded-for": s3Build.ip,
      },
    });
    assert.equal(logout.status, 204, "the PIN session should be revocable");
    const afterLogout = await fetch(new URL("/api/apps/current", secondaryOrigin), {
      headers: {
        cookie: s3Build.appCookie,
        "x-forwarded-for": s3Build.ip,
      },
    });
    assert.equal(afterLogout.status, 401, "a revoked PIN session must not access app status");

    await runReviewEligibilityPath(s3Build, localBuild);
    await runExpiredRequestPath();
    await runStorageUnavailablePath();
    await runConcurrentRequestPinPath();
  } finally {
    globalThis.fetch = originalFetch;
  }
  },
);
