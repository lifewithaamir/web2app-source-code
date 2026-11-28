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
  assert.match(workflow, /Verify selected logo and native compatibility in release AAB/);
  assert.match(workflow, /verify-release-apk-branding\.mjs "\$AAB"/);
  assert.match(workflow, /Record release APK size/);
  assert.match(workflow, /Record release AAB size/);
  assert.match(workflow, /verify-release-apk-branding\.mjs "\$APK"/);
  assert.match(workflow, /native-android\/app\/build\/outputs\/apk\/release/);
  assert.doesNotMatch(workflow, /expo prebuild/);
});

test("native wrapper keeps only internet access and opens configured websites", async () => {
  const [manifest, activity, gradle, config, viewer, keep, proguard, rootGradle, wrapper] = await Promise.all([
    text("app/src/main/AndroidManifest.xml"),
    text("app/src/main/java/com/webtoappcloud/wrapper/MainActivity.java"),
    text("app/build.gradle"),
    text("app/src/main/assets/web2app-config.json"),
    readFile(new URL("../app/viewer.tsx", import.meta.url), "utf8"),
    text("app/src/main/res/raw/keep.xml"),
    text("app/proguard-rules.pro"),
    text("build.gradle"),
    text("gradle/wrapper/gradle-wrapper.properties"),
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
  assert.match(activity, /while \(\(read = input\.read\(buffer\)\) != -1\)/);
  assert.match(activity, /message == null \|\| message\.length\(\) > MAX_BRIDGE_MESSAGE_LENGTH/);
  assert.match(activity, /mainHandler\.removeCallbacksAndMessages\(null\)/);
  assert.match(activity, /WebView\.pauseTimers\(\)/);
  assert.match(activity, /protected void onPause\(\)[\s\S]*?removePendingTask\(hideSplashTask\)[\s\S]*?removePendingTask\(hidePullRefreshTask\)/);
  assert.match(activity, /protected void onResume\(\)[\s\S]*?scheduleHideSplash\(webView\)/);
  assert.match(activity, /window\.removeEventListener\('pagehide',cleanup\)/);
  assert.match(activity, /NO_OP_JAVASCRIPT_RESULT/);
  assert.doesNotMatch(activity, /evaluateJavascript\([\s\S]{0,180}?,\s*null\)/);
  assert.match(viewer, /__WEBTOAPPCLOUD_WEBSITE_PULL_TO_REFRESH__/);
  assert.match(viewer, /enabled={!websiteHasPullToRefresh/);
  assert.match(viewer, /useFocusEffect/);
  assert.match(viewer, /AppState\.addEventListener/);
  assert.match(viewer, /__web2appBridgePause/);
  assert.match(viewer, /__web2appBridgeResume/);
  assert.match(gradle, /def appVersionCode = Integer\.valueOf/);
  assert.match(gradle, /versionCode\s*=\s*appVersionCode/);
  assert.match(gradle, /ANDROID_DEBUG_KEYSTORE_FILE/);
  assert.match(gradle, /minifyEnabled\s*=\s*true/);
  assert.match(gradle, /shrinkResources\s*=\s*false/);
  assert.match(gradle, /useLegacyPackaging\s*=\s*false/);
  assert.match(rootGradle, /com\.android\.application" version "8\.13\.2"/);
  assert.match(wrapper, /gradle-8\.14\.3-bin\.zip/);
  assert.match(proguard, /-keepattributes \*Annotation\*/);
  assert.match(proguard, /@android\.webkit\.JavascriptInterface <methods>/);
  assert.match(keep, /tools:keep="@drawable\/app_icon"/);
  assert.match(gradle, /androidx\.webkit:webkit/);
  assert.equal(JSON.parse(config).websiteUrl, "https://webtoappcloud.com/");
});

test("injected WebView scripts parse and handle missing DOM and native bridges", async () => {
  const [activity, viewer] = await Promise.all([
    text("app/src/main/java/com/webtoappcloud/wrapper/MainActivity.java"),
    readFile(new URL("../app/viewer.tsx", import.meta.url), "utf8"),
  ]);

  const nativeBridgeStart = activity.indexOf("private static final String PWA_AND_PAGE_BRIDGE =");
  const nativeBridgeEnd = activity.indexOf("private final Handler mainHandler", nativeBridgeStart);
  assert.ok(nativeBridgeStart >= 0 && nativeBridgeEnd > nativeBridgeStart);
  const nativeBridgeSource = activity.slice(nativeBridgeStart, nativeBridgeEnd);
  const nativeLiterals = [...nativeBridgeSource.matchAll(/\+\s+("(?:\\.|[^"\\])*")/g)]
    .map((match) => JSON.parse(match[1]));
  assert.ok(nativeLiterals.length > 0);
  assert.doesNotThrow(() => new Function(nativeLiterals.join("")));
  assert.match(nativeLiterals.join(""), /document\.documentElement/);
  assert.match(nativeLiterals.join(""), /if\(!b\|\|typeof b\.postMessage/);
  assert.match(nativeLiterals.join(""), /DOMContentLoaded/);

  const policy = viewer.match(/const nativeAppPwaPolicy = `([\s\S]*?)`;/)?.[1];
  const pageBridge = viewer.match(/const webPageBridge = `([\s\S]*?)`;/)?.[1];
  assert.ok(policy);
  assert.ok(pageBridge);
  assert.doesNotThrow(() => new Function(policy));
  assert.doesNotThrow(() => new Function(pageBridge.replace("${nativeAppPwaPolicy}", policy)));
});

test("APK and AAB workflows use the same Java 17 native template and validate output", async () => {
  const [apkWorkflow, playStoreWorkflow, rootGradle, wrapper] = await Promise.all([
    readFile(new URL("../../../.github/workflows/build.yml", import.meta.url), "utf8"),
    readFile(new URL("../../../.github/workflows/playstore-package.yml", import.meta.url), "utf8"),
    text("build.gradle"),
    text("gradle/wrapper/gradle-wrapper.properties"),
  ]);
  for (const workflow of [apkWorkflow, playStoreWorkflow]) {
    assert.match(workflow, /artifacts\/mobile\/native-android/);
    assert.match(workflow, /java-version: "17"/);
    assert.match(workflow, /apply-cloud-build-config\.mjs/);
    assert.match(workflow, /verify-release-apk-branding\.mjs/);
  }
  assert.match(rootGradle, /com\.android\.application" version "8\.13\.2"/);
  assert.match(wrapper, /gradle-8\.14\.3-bin\.zip/);
});

test("native APK and AAB release checks fail closed if native libraries are introduced", async () => {
  const [verifier, playStoreWorkflow] = await Promise.all([
    readFile(new URL("../scripts/verify-release-apk-branding.mjs", import.meta.url), "utf8"),
    readFile(new URL("../../../.github/workflows/playstore-package.yml", import.meta.url), "utf8"),
  ]);
  assert.match(verifier, /nativeLibraries\.length > 0/);
  assert.match(verifier, /16 KB ELF and package-alignment checks/);
  assert.match(verifier, /no native libraries are packaged/);
  assert.match(playStoreWorkflow, /Verify Play Store bundle branding and native compatibility/);
  assert.match(playStoreWorkflow, /verify-release-apk-branding\.mjs "\$AAB"/);
});
