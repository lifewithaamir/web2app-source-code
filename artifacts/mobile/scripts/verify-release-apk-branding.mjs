import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const projectRoot = path.resolve(import.meta.dirname, "..");
const apkPath = process.argv[2] ? path.resolve(process.argv[2]) : "";
const sourceIconPath = path.join(
  projectRoot,
  "native-android/app/src/main/res/drawable-nodpi/app_icon.png",
);
const manifestPath = path.join(
  projectRoot,
  "native-android/app/src/main/AndroidManifest.xml",
);
const activityPath = path.join(
  projectRoot,
  "native-android/app/src/main/java/com/webtoappcloud/wrapper/MainActivity.java",
);

function fail(message) {
  console.error(`[verify-release-apk-branding] ${message}`);
  process.exit(1);
}

if (!apkPath || !existsSync(apkPath)) {
  fail("Pass the path to the completed release APK.");
}
for (const requiredPath of [sourceIconPath, manifestPath, activityPath]) {
  if (!existsSync(requiredPath)) {
    fail(`Required Android branding source is missing: ${requiredPath}`);
  }
}

const manifest = readFileSync(manifestPath, "utf8");
const activity = readFileSync(activityPath, "utf8");
if (!manifest.includes('android:icon="@drawable/app_icon"')) {
  fail("The Android launcher icon is not configured to use app_icon.");
}
if (!activity.includes("logo.setImageResource(R.drawable.app_icon)")) {
  fail("The Android startup screen is not configured to use app_icon.");
}

let apkEntries;
try {
  apkEntries = execFileSync("unzip", ["-Z1", apkPath], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  })
    .split(/\r?\n/)
    .filter(Boolean);
} catch (error) {
  fail(`Could not list the release APK contents: ${error.message}`);
}

const packagedIconCandidates = apkEntries.filter((entry) =>
  /^res\/drawable[^/]*\/app_icon\.(?:png|webp)$/i.test(entry),
);
const packagedIconPath = packagedIconCandidates[0];
if (!packagedIconPath) {
  const similarlyNamedEntries = apkEntries.filter((entry) =>
    /(?:^|\/)app_icon(?:\.|$)/i.test(entry),
  );
  fail(
    `The release APK does not contain a drawable app_icon image. Similar entries: ${
      similarlyNamedEntries.join(", ") || "none"
    }.`,
  );
}

let packagedIcon;
try {
  packagedIcon = execFileSync("unzip", ["-p", apkPath, packagedIconPath], {
    maxBuffer: 8 * 1024 * 1024,
  });
} catch (error) {
  fail(`Could not extract the packaged app_icon image: ${error.message}`);
}

try {
  const [sourcePixels, packagedPixels] = await Promise.all([
    sharp(sourceIconPath)
      .resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha()
      .raw()
      .toBuffer(),
    sharp(packagedIcon)
      .resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha()
      .raw()
      .toBuffer(),
  ]);
  if (!sourcePixels.equals(packagedPixels)) {
    fail("The launcher/startup image in the APK does not match the selected app logo.");
  }
} catch (error) {
  fail(`The release APK branding image could not be verified: ${error.message}`);
}

console.log(
  `[verify-release-apk-branding] Verified selected logo in launcher and startup resource ${packagedIconPath}.`,
);
