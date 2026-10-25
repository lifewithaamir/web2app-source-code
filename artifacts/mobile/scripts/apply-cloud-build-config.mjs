import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const projectRoot = path.resolve(import.meta.dirname, "..");
const payloadText = process.env.WEB2APP_BUILD_CONFIG;

if (!payloadText) {
  console.log("No cloud build payload was provided; keeping the checked-in app config.");
  process.exit(0);
}

const payload = JSON.parse(payloadText);
const appName = String(payload.appName ?? "").trim();
const websiteUrl = new URL(String(payload.websiteUrl ?? ""));
const themeColor = String(payload.themeColor ?? "");
const defaultLanguage = String(payload.defaultLanguage ?? "en");
const themeByColor = {
  "#d4af37": { id: "dark-luxury", accent: "#d4af37" },
  "#00d4ff": { id: "modern-ocean", accent: "#00d4ff" },
  "#374151": { id: "minimal-clean", accent: "#374151" },
  "#14532d": { id: "emerald-pro", accent: "#d4af37" },
  "#d946ef": { id: "vibrant-purple", accent: "#d946ef" },
  "#dc2626": { id: "sunset-crimson", accent: "#dc2626" },
};

if (!appName || appName.length > 60) {
  throw new Error("The app name must contain 1 to 60 characters.");
}
if (!["https:", "http:"].includes(websiteUrl.protocol)) {
  throw new Error("The website URL must use HTTP or HTTPS.");
}
if (!/^#[0-9a-fA-F]{6}$/.test(themeColor)) {
  throw new Error("The app theme color must be a six-digit hexadecimal color.");
}
if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(defaultLanguage)) {
  throw new Error("The default language code is invalid.");
}

const configPath = path.join(projectRoot, "config.js");
const appJsonPath = path.join(projectRoot, "app.json");
const existingConfigText = await fs.readFile(configPath, "utf8");
const appJson = JSON.parse(await fs.readFile(appJsonPath, "utf8"));
const currentThemeMatch = existingConfigText.match(
  /defaultTheme:\s*['"]([^'"]+)['"]/,
);
const currentTaglineMatch = existingConfigText.match(
  /splashTagline:\s*['"]([^'"]+)['"]/,
);
const selectedTheme = themeByColor[themeColor.toLowerCase()];

const mobileConfig = {
  appName,
  websiteUrl: websiteUrl.toString(),
  showAppHeader: false,
  enableBackToTop: true,
  logo: payload.logoUrl ?? null,
  language: defaultLanguage,
  selectedLanguages: Array.isArray(payload.selectedLanguages)
    ? payload.selectedLanguages
    : [defaultLanguage],
  primaryColor: selectedTheme?.accent ?? themeColor,
  themeSettings: {
    defaultTheme: selectedTheme?.id ?? currentThemeMatch?.[1] ?? "dark-luxury",
    splashTagline: currentTaglineMatch?.[1] ?? "Build, convert, launch",
  },
};
await fs.writeFile(
  configPath,
  `export default ${JSON.stringify(mobileConfig, null, 2)};\n`,
);

const expo = appJson.expo;
expo.name = appName;
expo.splash = {
  ...expo.splash,
  image: "./assets/images/icon.png",
  resizeMode: "contain",
  backgroundColor: "#f8f5ee",
};

if (payload.logoUrl) {
  const logoUrl = new URL(String(payload.logoUrl));
  if (!["https:", "http:"].includes(logoUrl.protocol)) {
    throw new Error("The app logo URL must use HTTP or HTTPS.");
  }
  const response = await fetch(logoUrl, { signal: AbortSignal.timeout(20_000) });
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
      background: { r: 248, g: 245, b: 238, alpha: 1 },
    })
    .png()
    .toBuffer();
  await fs.writeFile(
    path.join(projectRoot, "assets/images/icon.png"),
    png,
  );
}

await fs.writeFile(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);
console.log(`Applied cloud build configuration for "${appName}".`);
