const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const ADSENSE_CLIENT_ID = /^ca-pub-\d{16}$/;
const ADSENSE_SLOT_ID = /^\d{1,20}$/;
const ADSENSE_FORMATS = new Set([
  "auto",
  "fluid",
  "rectangle",
  "horizontal",
  "vertical",
  "autorelaxed",
]);

export type AdPlacement = "header" | "sidebar" | "content" | "footer";
export type ParsedAdSenseCode = {
  clientId: string;
  slotId: string;
  format: string;
  responsive: boolean;
};

export function siteUrl(): string {
  const configured = process.env.SITE_URL?.trim() || "https://webtoappcloud.com";
  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new Error("SITE_URL must be an absolute HTTP or HTTPS URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("SITE_URL must use HTTP or HTTPS.");
  }
  return parsed.origin;
}

export function normalizeYouTubeVideoUrl(input: string | null | undefined): string | null {
  const raw = input?.trim();
  if (!raw) return null;

  let candidate = raw;
  if (raw.includes("<")) {
    const iframe = raw.match(/<iframe\b[^>]*\bsrc\s*=\s*(["'])([^"']+)\1[^>]*>[\s\S]*?<\/iframe\s*>/i);
    if (!iframe) {
      throw new Error("Paste a YouTube video URL or a standard YouTube iframe embed.");
    }
    candidate = iframe[2];
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error("Enter a valid YouTube video URL or iframe embed.");
  }
  if (url.protocol !== "https:") {
    throw new Error("YouTube video links must use HTTPS.");
  }

  const host = url.hostname.toLowerCase();
  let videoId = "";
  if (host === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0] ?? "";
  } else if (
    host === "youtube.com" ||
    host === "www.youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtube-nocookie.com" ||
    host === "www.youtube-nocookie.com"
  ) {
    if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v") ?? "";
    } else {
      videoId = url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)\/?$/)?.[1] ?? "";
    }
  } else {
    throw new Error("Only YouTube video URLs and embeds are supported.");
  }

  if (!YOUTUBE_ID.test(videoId)) {
    throw new Error("The YouTube video ID is not valid.");
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}

function readAttributes(
  source: string,
  allowed: Set<string>,
): Record<string, string | true> {
  const attributes: Record<string, string | true> = {};
  const remaining = source.replace(
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g,
    (whole, rawName: string, doubleQuoted?: string, singleQuoted?: string) => {
      const name = rawName.toLowerCase();
      if (!allowed.has(name) || name in attributes) {
        throw new Error(`Unsupported or repeated ad-code attribute: ${name}.`);
      }
      if (whole.includes("=") && doubleQuoted === undefined && singleQuoted === undefined) {
        throw new Error(`Ad-code attribute ${name} must use a quoted value.`);
      }
      attributes[name] = doubleQuoted ?? singleQuoted ?? true;
      return "";
    },
  );
  if (remaining.trim()) {
    throw new Error("The ad code contains unsupported attributes.");
  }
  return attributes;
}

export function parseAdSenseSnippet(code: string): ParsedAdSenseCode {
  if (code.length > 10_000) {
    throw new Error("Ad code must be no longer than 10,000 characters.");
  }

  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  const scripts = [...code.matchAll(scriptPattern)];
  if (scripts.length !== 2) {
    throw new Error(
      "Paste one standard Google AdSense unit snippet with its Google script and push call.",
    );
  }

  const externalScripts = scripts.filter((match) => /\bsrc\s*=/i.test(match[1]));
  const inlineScripts = scripts.filter((match) => !/\bsrc\s*=/i.test(match[1]));
  if (externalScripts.length !== 1 || inlineScripts.length !== 1) {
    throw new Error("The snippet must contain one Google AdSense script and one standard push call.");
  }

  const externalAttributes = readAttributes(
    externalScripts[0][1],
    new Set(["async", "src", "crossorigin"]),
  );
  if (externalAttributes.async !== true) {
    throw new Error("The Google AdSense script must load asynchronously.");
  }
  const src = externalAttributes.src;
  if (typeof src !== "string") {
    throw new Error("The Google AdSense script URL is missing.");
  }

  let scriptUrl: URL;
  try {
    scriptUrl = new URL(src);
  } catch {
    throw new Error("The ad script URL is invalid.");
  }
  if (
    scriptUrl.protocol !== "https:" ||
    scriptUrl.hostname !== "pagead2.googlesyndication.com" ||
    scriptUrl.pathname !== "/pagead/js/adsbygoogle.js" ||
    [...scriptUrl.searchParams.keys()].some((key) => key !== "client")
  ) {
    throw new Error("Only the official Google AdSense script URL is supported.");
  }
  const scriptClient = scriptUrl.searchParams.get("client");
  if (scriptClient && !ADSENSE_CLIENT_ID.test(scriptClient)) {
    throw new Error("The publisher ID in the script URL is not valid.");
  }
  if (
    externalAttributes.crossorigin !== undefined &&
    externalAttributes.crossorigin !== "anonymous"
  ) {
    throw new Error("The Google AdSense script must use crossorigin=anonymous.");
  }

  const inlineCode = inlineScripts[0][2].replace(/\s+/g, "");
  if (!/^\(?adsbygoogle=window\.adsbygoogle\|\|\[\]\)?\.push\(\{\}\);?$/.test(inlineCode)) {
    throw new Error("Inline JavaScript is not allowed; use the standard AdSense push call.");
  }

  const insPattern = /<ins\b([^>]*)>\s*<\/ins\s*>/gi;
  const adElements = [...code.matchAll(insPattern)];
  if (adElements.length !== 1) {
    throw new Error("The snippet must contain exactly one AdSense ad unit.");
  }
  const attributes = readAttributes(
    adElements[0][1],
    new Set([
      "class",
      "data-ad-client",
      "data-ad-slot",
      "data-ad-format",
      "data-full-width-responsive",
      "style",
    ]),
  );
  if (attributes.class !== "adsbygoogle") {
    throw new Error("The snippet must use the standard adsbygoogle unit.");
  }
  if (
    attributes.style !== undefined &&
    attributes.style !== "display:block" &&
    attributes.style !== "display: block" &&
    attributes.style !== "display:inline-block" &&
    attributes.style !== "display: inline-block"
  ) {
    throw new Error("Only a standard block or inline-block AdSense unit is supported.");
  }

  const clientId = attributes["data-ad-client"];
  const slotId = attributes["data-ad-slot"];
  const format = attributes["data-ad-format"] ?? "auto";
  const responsive = attributes["data-full-width-responsive"] ?? "true";
  if (typeof clientId !== "string" || !ADSENSE_CLIENT_ID.test(clientId)) {
    throw new Error("The AdSense publisher ID must use the format ca-pub- followed by 16 digits.");
  }
  if (typeof slotId !== "string" || !ADSENSE_SLOT_ID.test(slotId)) {
    throw new Error("The AdSense slot ID must contain 1 to 20 digits.");
  }
  if (scriptClient && scriptClient !== clientId) {
    throw new Error("The script publisher ID must match the ad unit publisher ID.");
  }
  if (typeof format !== "string" || !ADSENSE_FORMATS.has(format)) {
    throw new Error("This AdSense ad format is not supported.");
  }
  if (responsive !== "true" && responsive !== "false") {
    throw new Error("The responsive setting must be true or false.");
  }

  const remaining = code
    .replace(scriptPattern, "")
    .replace(insPattern, "")
    .trim();
  if (remaining) {
    throw new Error("The snippet contains unsupported HTML or JavaScript.");
  }

  return {
    clientId,
    slotId,
    format,
    responsive: responsive === "true",
  };
}

export function formatAdSenseSnippet(ad: ParsedAdSenseCode): string {
  return [
    `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ad.clientId}" crossorigin="anonymous"></script>`,
    `<ins class="adsbygoogle" style="display:block" data-ad-client="${ad.clientId}" data-ad-slot="${ad.slotId}" data-ad-format="${ad.format}" data-full-width-responsive="${ad.responsive}"></ins>`,
    "<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>",
  ].join("\n");
}
