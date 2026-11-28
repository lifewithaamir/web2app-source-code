import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import contract from "../constants/app-build-contract.json" with { type: "json" };

const supportedLanguages = new Map(
  contract.languages.map((language) => [language.code, language]),
);
const themesByBuildColor = new Map(
  contract.themes.map((theme) => [theme.buildColor.toLowerCase(), theme]),
);
const supportedLogoRatios = new Set(contract.logoRatios);

export async function applyCloudBuildConfig({
  projectRoot = path.resolve(import.meta.dirname, ".."),
  payload,
  fetchImpl = fetch,
}) {
  const appName = String(payload.appName ?? "").trim();
  let websiteUrl;
  try {
    websiteUrl = new URL(String(payload.websiteUrl ?? ""));
  } catch {
    throw new Error("The website URL must use HTTP or HTTPS.");
  }
  const themeColor = String(payload.themeColor ?? "");
  const applicationId =
    payload.applicationId === undefined || payload.applicationId === null
      ? null
      : String(payload.applicationId).trim();
  const versionName =
    payload.versionName === undefined || payload.versionName === null
      ? null
      : String(payload.versionName).trim();
  const versionCode =
    payload.versionCode === undefined || payload.versionCode === null
      ? null
      : Number(payload.versionCode);
  const defaultLanguage = String(payload.defaultLanguage ?? contract.defaultLanguage);
  const selectedLanguages = Array.isArray(payload.selectedLanguages)
    ? payload.selectedLanguages
    : [defaultLanguage];
  const logoRatio = String(payload.logoRatio ?? "1:1");
  for (const name of ["enablePullToRefresh", "enableBackToTop"]) {
    if (payload[name] !== undefined && typeof payload[name] !== "boolean") {
      throw new Error(`${name} must be a boolean.`);
    }
  }
  const enablePullToRefresh = payload.enablePullToRefresh === true;
  const enableBackToTop = payload.enableBackToTop === true;
  const selectedTheme = themesByBuildColor.get(themeColor.toLowerCase());

  if (!appName || appName.length > 60 || /[\u0000-\u001f\u007f]/u.test(appName)) {
    throw new Error("The app name must contain 1 to 60 characters.");
  }
  if (
    applicationId &&
    !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/.test(applicationId)
  ) {
    throw new Error("The Android application ID is invalid.");
  }
  if (
    (versionName === null) !== (versionCode === null) ||
    (versionName !== null && !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(versionName)) ||
    (versionCode !== null &&
      (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2_100_000_000))
  ) {
    throw new Error("The Play Store version name or version code is invalid.");
  }
  if (!["https:", "http:"].includes(websiteUrl.protocol)) {
    throw new Error("The website URL must use HTTP or HTTPS.");
  }
  if (!websiteUrl.hostname) {
    throw new Error("The website URL must include a valid host.");
  }
  if (!selectedTheme) {
    throw new Error("Choose one of the supported app themes.");
  }
  if (!supportedLogoRatios.has(logoRatio)) {
    throw new Error("Choose one of the supported logo image ratios.");
  }
  if (
    !supportedLanguages.has(defaultLanguage) ||
    !Array.isArray(selectedLanguages) ||
    selectedLanguages.length === 0 ||
    selectedLanguages.some((language) => !supportedLanguages.has(language)) ||
    !selectedLanguages.includes(defaultLanguage)
  ) {
    throw new Error("Choose supported languages and include the default language.");
  }

  const projectConfigPath = path.join(projectRoot, "config.js");
  const appJsonPath = path.join(projectRoot, "app.json");
  const existingConfigText = await fs.readFile(projectConfigPath, "utf8");
  const appJson = JSON.parse(await fs.readFile(appJsonPath, "utf8"));
  const currentTaglineMatch = existingConfigText.match(
    /splashTagline:\s*['"]([^'"]+)['"]/,
  );
  const selectedLanguage = supportedLanguages.get(defaultLanguage);
  const splashBackground = selectedTheme.colors.bg;
  const splashBackgroundRgb = {
    r: Number.parseInt(splashBackground.slice(1, 3), 16),
    g: Number.parseInt(splashBackground.slice(3, 5), 16),
    b: Number.parseInt(splashBackground.slice(5, 7), 16),
    alpha: 1,
  };
  const mobileConfig = {
    appName,
    websiteUrl: websiteUrl.toString(),
    showAppHeader: false,
    enablePullToRefresh,
    enableBackToTop,
    // The upload is retained only for a limited time. The selected logo is
    // already bundled into icon.png below, so custom-splash must use that
    // bundled asset instead of a URL that can expire after the request does.
    logo: null,
    language: defaultLanguage,
    languageDirection: selectedLanguage.dir,
    selectedLanguages,
    primaryColor: selectedTheme.colors.accent,
    logoRatio,
    themeSettings: {
      defaultTheme: selectedTheme.id,
      splashTagline: currentTaglineMatch?.[1] ?? "Build, convert, launch",
    },
  };
  const nativeBuildConfig = {
    appName,
    websiteUrl: websiteUrl.toString(),
    applicationId: applicationId ?? "com.anonymous.mobile",
    versionName: versionName ?? String(appJson.expo.version ?? "1.0.0"),
    versionCode: versionCode ?? Number(appJson.expo.android?.versionCode ?? 1),
    backgroundColor: splashBackground,
    accentColor: selectedTheme.colors.accent,
    enablePullToRefresh,
    enableBackToTop,
    defaultLanguage,
    languageDirection: selectedLanguage.dir,
    selectedLanguages,
    logoRatio,
  };

  appJson.expo.name = appName;
  if (versionName !== null) appJson.expo.version = versionName;
  appJson.expo.splash = {
    ...appJson.expo.splash,
    image: "./assets/images/icon.png",
    resizeMode: "contain",
    backgroundColor: splashBackground,
  };
  appJson.expo.android = {
    ...(appJson.expo.android ?? {}),
    supportsRTL: true,
    ...(applicationId ? { package: applicationId } : {}),
    ...(versionCode === null ? {} : { versionCode }),
  };

  if (payload.logoUrl) {
    let logoUrl;
    try {
      logoUrl = new URL(String(payload.logoUrl));
    } catch {
      throw new Error("The app logo URL must use HTTP or HTTPS.");
    }
    if (!["https:", "http:"].includes(logoUrl.protocol)) {
      throw new Error("The app logo URL must use HTTP or HTTPS.");
    }
    if (!logoUrl.hostname) {
      throw new Error("The app logo URL must include a valid host.");
    }
    const response = await fetchImpl(logoUrl, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) {
      throw new Error(`The app logo could not be downloaded (HTTP ${response.status}).`);
    }
    const logo = Buffer.from(await response.arrayBuffer());
    if (!logo.length || logo.length > 5 * 1024 * 1024) {
      throw new Error("The app logo must be smaller than 5 MB.");
    }
    const png = await sharp(logo)
      .resize(512, 512, {
        fit: "contain",
        background: splashBackgroundRgb,
      })
      .png()
      .toBuffer();
    await fs.writeFile(
      path.join(projectRoot, "assets/images/icon.png"),
      png,
    );
  }

  const nativeResourceDirectory = path.join(
    projectRoot,
    "native-android/app/src/main/res/drawable-nodpi",
  );
  const nativeAssetDirectory = path.join(
    projectRoot,
    "native-android/app/src/main/assets",
  );
  await fs.mkdir(nativeResourceDirectory, { recursive: true });
  await fs.mkdir(nativeAssetDirectory, { recursive: true });
  await fs.copyFile(
    path.join(projectRoot, "assets/images/icon.png"),
    path.join(nativeResourceDirectory, "app_icon.png"),
  );
  await fs.writeFile(
    path.join(nativeAssetDirectory, "web2app-config.json"),
    `${JSON.stringify(nativeBuildConfig, null, 2)}\n`,
  );

  await fs.writeFile(
    projectConfigPath,
    `export default ${JSON.stringify(mobileConfig, null, 2)};\n`,
  );
  await fs.writeFile(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);
  return { mobileConfig, appJson };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const payloadText = process.env.WEB2APP_BUILD_CONFIG;
  if (!payloadText) {
    console.log("No cloud build payload was provided; keeping the checked-in app config.");
  } else {
    await applyCloudBuildConfig({ payload: JSON.parse(payloadText) });
    console.log("Applied cloud build configuration.");
  }
}
