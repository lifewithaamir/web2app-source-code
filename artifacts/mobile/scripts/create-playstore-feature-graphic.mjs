import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import contract from "../constants/app-build-contract.json" with { type: "json" };

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export async function createPlayStoreFeatureGraphic({
  projectRoot = path.resolve(import.meta.dirname, ".."),
  config = JSON.parse(process.env.WEB2APP_BUILD_CONFIG ?? "{}"),
  outputPath = process.env.PLAYSTORE_FEATURE_OUTPUT ??
    path.join(projectRoot, "assets/images/play-store-feature-graphic.png"),
} = {}) {
  const theme = contract.themes.find(
    (item) => item.buildColor.toLowerCase() === String(config.themeColor ?? "").toLowerCase(),
  );
  const accent = theme?.colors.accent ?? "#2b81b7";
  const appName = String(config.appName ?? "Android App").trim().slice(0, 60);
  const words = appName.split(/\s+/).filter(Boolean);
  const titleLines = [];
  for (const word of words.length ? words : ["Android App"]) {
    const last = titleLines.at(-1);
    if (last && `${last} ${word}`.length <= 20) {
      titleLines[titleLines.length - 1] = `${last} ${word}`;
    } else {
      titleLines.push(word);
    }
  }
  while (titleLines.length > 2) {
    titleLines[1] = `${titleLines[1]} ${titleLines.pop()}`;
  }
  const titleSvg = titleLines
    .map((line, index) =>
      `<tspan x="430" dy="${index === 0 ? 0 : 43}">${escapeXml(line)}</tspan>`,
    )
    .join("");
  let hostname = "";
  try {
    hostname = new URL(String(config.websiteUrl ?? "")).hostname;
  } catch {
    hostname = "";
  }
  const logoPath = path.join(projectRoot, "assets/images/icon.png");
  await fs.access(logoPath);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  const background = Buffer.from(`<svg width="1024" height="500" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f8f5ee"/>
        <stop offset="1" stop-color="#eaf2f0"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="500" rx="32" fill="url(#bg)"/>
    <circle cx="872" cy="62" r="174" fill="${accent}" opacity=".10"/>
    <circle cx="925" cy="478" r="160" fill="${accent}" opacity=".08"/>
    <rect x="65" y="90" width="310" height="310" rx="52" fill="#ffffff" opacity=".93"/>
    <text x="430" y="195" fill="#24394a" font-family="Arial, sans-serif" font-size="27" font-weight="700" letter-spacing="4">ANDROID APP</text>
    <text x="430" y="${titleLines.length > 1 ? 260 : 270}" fill="#24394a" font-family="Arial, sans-serif" font-size="${titleLines.length > 1 ? 38 : 52}" font-weight="700">${titleSvg}</text>
    <rect x="430" y="300" width="118" height="7" rx="4" fill="${accent}"/>
    <text x="430" y="355" fill="#617783" font-family="Arial, sans-serif" font-size="26">Your website, ready for Android</text>
    <text x="430" y="405" fill="#75888f" font-family="Arial, sans-serif" font-size="20">${escapeXml(hostname)}</text>
  </svg>`);
  const logo = await sharp(logoPath)
    .resize(240, 240, { fit: "contain", background: "#ffffff" })
    .png()
    .toBuffer();

  await sharp(background)
    .composite([{ input: logo, left: 100, top: 125 }])
    .png()
    .toFile(outputPath);
  return outputPath;
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  await createPlayStoreFeatureGraphic();
}
