import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const projectRoot = new URL("../native-android/", import.meta.url);
const text = async (relativePath) =>
  readFile(new URL(relativePath, projectRoot), "utf8");

test("customer APK workflow uses the slim native wrapper and records its size", async () => {
  const workflow = await readFile(
    new URL("../../../.github/workflows/build.yml", import.meta.url),
    "utf8",
  );

  assert.match(workflow, /Native Android APK build for PIN/);
  assert.match(workflow, /test_app_name:/);
  assert.match(workflow, /test_website_url:/);
  assert.match(workflow, /test_application_id:/);
  assert.match(workflow, /Apply request branding or manual test profile/);
  assert.match(workflow, /TEST_APP_NAME/);
  assert.match(workflow, /TEST_WEBSITE_URL/);
  assert.match(workflow, /TEST_APPLICATION_ID/);
  assert.match(workflow, /com\.webtoappcloud\.testapp/);
  assert.match(workflow, /working-directory: artifacts\/mobile\/native-android/);
  assert.match(workflow, /Prepare APK signing key/);
  assert.match(workflow, /keytool -genkeypair/);
  assert.match(workflow, /ANDROID_DEBUG_KEYSTORE_FILE/);
  assert.match(workflow, /assembleRelease --no-daemon/);
  assert.match(workflow, /Build release AAB for native verification/);
  assert.match(workflow, /bundleRelease --no-daemon/);
  assert.match(workflow, /Record release APK size/);
  assert.match(workflow, /Record release AAB size/);
  assert.match(workflow, /native-android\/app\/build\/outputs\/apk\/release/);
  assert.doesNotMatch(workflow, /expo prebuild/);
});

test("native wrapper keeps only internet access and opens configured websites", async () => {
  const [manifest, activity, gradle, config, viewer, keep] = await Promise.all([
    text("app/src/main/AndroidManifest.xml"),
    text("app/src/main/java/com/webtoappcloud/wrapper/MainActivity.java"),
    text("app/build.gradle"),
    text("app/src/main/assets/web2app-config.json"),
    readFile(new URL("../app/viewer.tsx", import.meta.url), "utf8"),
    text("app/src/main/res/raw/keep.xml"),
  ]);

  assert.match(manifest, /android\.permission\.INTERNET/);
  assert.match(manifest, /android\.permission\.WRITE_EXTERNAL_STORAGE/);
  assert.match(manifest, /android:maxSdkVersion="28"/);
  assert.doesNotMatch(manifest, /READ_EXTERNAL_STORAGE|SYSTEM_ALERT_WINDOW|screenOrientation="portrait"/);
  assert.match(manifest, /resizeableActivity="true"/);
  assert.match(activity, /WebViewCompat\.addDocumentStartJavaScript/);
  assert.match(activity, /setJavaScriptEnabled\(true\)/);
  assert.match(activity, /setDomStorageEnabled\(true\)/);
  assert.match(activity, /onShowFileChooser/);
  assert.match(activity, /setDownloadListener/);
  assert.match(activity, /public void downloadFile\(String url, String fileName, String mimeType\)/);
  assert.match(activity, /isAllowedNativeBridgeDownload\(url\)/);
  assert.match(activity, /\/api\/apps\/current\/download/);
  assert.match(activity, /requestPermissions\(/);
  assert.match(activity, /CookieManager\.getInstance\(\)\.getCookie\(url\)/);
  assert.match(activity, /setDestinationInExternalPublicDir/);
  assert.match(activity, /window\.scrollTo/);
  assert.match(activity, /config\.optBoolean\("enablePullToRefresh", false\)/);
  assert.match(activity, /config\.optBoolean\("enableBackToTop", false\)/);
  assert.match(activity, /config\.optBoolean\("enablePullToRefresh", false\)[\s\S]*?&& !websiteHasPullToRefresh\s*\n\s*&& getScrollY\(\) <= 0/);
  assert.match(activity, /__WEBTOAPPCLOUD_WEBSITE_PULL_TO_REFRESH__/);
  assert.match(activity, /websiteHasBackToTop/);
  assert.match(activity, /websiteHasPullToRefresh/);
  assert.match(viewer, /__WEBTOAPPCLOUD_WEBSITE_PULL_TO_REFRESH__/);
  assert.match(viewer, /enabled={!websiteHasPullToRefresh/);
  assert.match(gradle, /def appVersionCode = Integer\.valueOf/);
  assert.match(gradle, /versionCode appVersionCode/);
  assert.match(gradle, /ANDROID_DEBUG_KEYSTORE_FILE/);
  assert.match(gradle, /minifyEnabled true/);
  assert.match(gradle, /shrinkResources true/);
  assert.match(keep, /tools:keep="@drawable\/app_icon"/);
  assert.match(gradle, /androidx\.webkit:webkit/);
  assert.equal(JSON.parse(config).websiteUrl, "https://webtoappcloud.com/");
});
