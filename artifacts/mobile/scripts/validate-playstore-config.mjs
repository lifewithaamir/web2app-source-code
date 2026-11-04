import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const applicationIdPattern = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/;
const versionNamePattern = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;

export function validatePlayStoreBuildConfig(config) {
  const applicationId = String(config?.applicationId ?? "").trim();
  if (!applicationId) return "The Play Store package name is missing.";
  if (!applicationIdPattern.test(applicationId)) {
    return "The Play Store package name is invalid.";
  }

  const versionName = String(config?.versionName ?? "").trim();
  if (!versionNamePattern.test(versionName)) {
    return "The Play Store version name is missing or invalid.";
  }

  const versionCode = Number(config?.versionCode);
  if (
    !Number.isSafeInteger(versionCode) ||
    versionCode < 1 ||
    versionCode > 2_100_000_000
  ) {
    return "The Play Store version code is missing or invalid.";
  }

  return null;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  let config;
  try {
    config = JSON.parse(process.env.PLAYSTORE_CONFIG ?? "");
  } catch {
    config = null;
  }

  const reason =
    config === null
      ? "Play Store package details are missing or invalid."
      : validatePlayStoreBuildConfig(config);

  if (reason) {
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, `reason=${reason}\n`);
    }
    console.error(reason);
    process.exitCode = 1;
  }
}
