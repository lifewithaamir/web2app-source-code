import { logger } from "./logger";

export type BuildDispatchPayload = {
  pin: string;
  buildRequestedAt: string;
  app: {
    appName: string;
    websiteUrl: string;
    themeColor: string;
    logoUrl: string | null;
    selectedLanguages: string[];
    defaultLanguage: string;
  };
  callbacks: {
    artifactUploadUrl: string;
    completeUrl: string;
    failedUrl: string;
  };
};

export type PlayStoreDispatchPayload = {
  pin: string;
  buildRequestedAt: string;
  playStore: {
    appName: string;
    websiteUrl: string;
    themeColor: string;
    logoRatio: string;
    logoUrl: string | null;
    selectedLanguages: string[];
    defaultLanguage: string;
    applicationId: string;
    versionName: string;
    versionCode: number;
    expectedCertificateSha256: string | null;
  };
  callbacks: {
    packageUploadUrl: string;
    signingVaultUploadUrl: string;
    completeUrl: string;
    failedUrl: string;
    signingSourceUrl: string | null;
  };
};

function configuredPublicBaseUrl(): string | undefined {
  const configuredUrl = process.env.PUBLIC_BASE_URL?.trim();
  if (configuredUrl) return configuredUrl;

  const replitDevDomain =
    process.env.NODE_ENV === "production"
      ? undefined
      : process.env.REPLIT_DEV_DOMAIN?.trim();
  return replitDevDomain ? `https://${replitDevDomain}` : undefined;
}

export function publicUrl(path: string): string {
  const base = configuredPublicBaseUrl();
  if (!base) {
    throw new Error(
      "PUBLIC_BASE_URL must be configured to accept build callbacks from GitHub Actions.",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    throw new Error("PUBLIC_BASE_URL must be an absolute HTTP or HTTPS URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("PUBLIC_BASE_URL must use HTTP or HTTPS.");
  }
  return new URL(path, parsed).toString();
}

export function publicUrlOrRelative(urlOrPath: string): string {
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const base = configuredPublicBaseUrl();
  return base ? publicUrl(urlOrPath) : urlOrPath;
}

async function dispatchRepositoryEvent(
  eventType: "web2app_build" | "web2app_playstore",
  payload: BuildDispatchPayload | PlayStoreDispatchPayload,
): Promise<void> {
  const payloadPropertyCount = Object.keys(payload).length;
  if (payloadPropertyCount > 10) {
    throw new Error(
      `GitHub repository_dispatch accepts at most 10 top-level client_payload properties; received ${payloadPropertyCount}.`,
    );
  }

  const token =
    process.env.GITHUB_TOKEN ?? process.env.GITHUB_PERSONAL_ACCESS_TOKEN;
  const repository =
    process.env.GITHUB_REPOSITORY ?? "webtoappcloud/webtoappcloud";
  const [defaultOwner, defaultRepo] = repository.split("/");
  const owner = process.env.GITHUB_OWNER ?? defaultOwner;
  const repo = process.env.GITHUB_REPO ?? defaultRepo;
  if (!token || !owner || !repo) {
    throw new Error(
      "GitHub Actions builds need GITHUB_TOKEN (or GITHUB_PERSONAL_ACCESS_TOKEN) and GITHUB_REPOSITORY=owner/repository.",
    );
  }
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        event_type: eventType,
        client_payload: payload,
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    logger.error(
      { status: response.status, owner, repo, detail: detail.slice(0, 300) },
      "GitHub Actions build dispatch failed",
    );
    throw new Error(
      `GitHub Actions could not start a build (HTTP ${response.status}). Check repository dispatch permissions.`,
    );
  }
}

export async function dispatchBuild(payload: BuildDispatchPayload): Promise<void> {
  await dispatchRepositoryEvent("web2app_build", payload);
}

export async function dispatchPlayStoreBuild(
  payload: PlayStoreDispatchPayload,
): Promise<void> {
  await dispatchRepositoryEvent("web2app_playstore", payload);
}
