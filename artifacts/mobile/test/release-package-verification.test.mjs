import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const sourceIcon = new URL(
  "../native-android/app/src/main/res/drawable-nodpi/app_icon.png",
  import.meta.url,
);
const verifier = new URL("../scripts/verify-release-apk-branding.mjs", import.meta.url);

async function makePackage(directory, archiveName, resourcePrefix, includeNativeLibrary = false) {
  const root = path.join(directory, `${archiveName}-contents`);
  const iconDirectory = path.join(root, resourcePrefix, "res", "drawable-nodpi-v4");
  await mkdir(iconDirectory, { recursive: true });
  await copyFile(sourceIcon, path.join(iconDirectory, "app_icon.png"));
  if (includeNativeLibrary) {
    const libraryDirectory = path.join(root, resourcePrefix, "lib", "arm64-v8a");
    await mkdir(libraryDirectory, { recursive: true });
    await writeFile(path.join(libraryDirectory, "libunexpected.so"), "not an ELF file");
  }

  const archivePath = path.join(directory, archiveName);
  const archiveRoot = resourcePrefix || "res";
  const zipResult = spawnSync("zip", ["-q", "-r", archivePath, archiveRoot], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(zipResult.status, 0, zipResult.stderr);
  return archivePath;
}

test("release verifier checks packaged APK/AAB branding and skips 16 KB checks without native code", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "webtoapp-release-package-"));
  t.after(() => rm(directory, { recursive: true, force: true }));

  for (const [name, rootPrefix] of [
    ["sample.apk", ""],
    ["sample.aab", "base"],
  ]) {
    const archivePath = await makePackage(directory, name, rootPrefix);
    const result = spawnSync(process.execPath, [verifier.pathname, archivePath], {
      cwd: projectRoot,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Verified selected logo/);
    assert.match(result.stdout, /no native libraries are packaged/);
  }
});

test("release verifier blocks APK/AABs that add unchecked native libraries", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "webtoapp-native-library-"));
  t.after(() => rm(directory, { recursive: true, force: true }));

  const archivePath = await makePackage(directory, "unexpected.aab", "base", true);
  const result = spawnSync(process.execPath, [verifier.pathname, archivePath], {
    cwd: projectRoot,
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /16 KB ELF and package-alignment checks/);
});
