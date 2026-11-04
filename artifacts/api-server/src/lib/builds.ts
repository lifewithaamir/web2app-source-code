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
    buildAttemptId: string;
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
    startedUrl: string;
    completeUrl: string;
    failedUrl: string;
    signingSourceUrl: string | null;
  };
};

export const PLAY_STORE_WORKFLOW_PATH =
  ".github/workflows/playstore-package.yml";

export type PlayStoreWorkflowRun = {
  id: string;
  path: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  displayTitle: string;
};

type GitHubConfig = { token: string; owner: string; repo: string };

function githubConfig(): GitHubConfig {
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
  return { token, owner, repo };
}

function githubHeaders(token: string) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
  };
}

function parsePlayStoreWorkflowRun(value: unknown): PlayStoreWorkflowRun | null {
  if (!value || typeof value !== "object") return null;
  const run = value as Record<string, unknown>;
  if (
    (typeof run.id !== "number" && typeof run.id !== "string") ||
    typeof run.path !== "string" ||
    typeof run.status !== "string" ||
    typeof run.created_at !== "string"
  ) {
    return null;
  }
  return {
    id: String(run.id),
    path: run.path,
    status: run.status,
    conclusion: typeof run.conclusion === "string" ? run.conclusion : null,
    createdAt: run.created_at,
    displayTitle:
      typeof run.display_title === "string" ? run.display_title : "",
  };
}

function isPlayStoreWorkflowRun(run: PlayStoreWorkflowRun): boolean {
  return (
    run.path.split("@", 1)[0] === PLAY_STORE_WORKFLOW_PATH &&
    /^\d+$/.test(run.id)
  );
}

async function fetchGitHubJson<T>(
  config: GitHubConfig,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}${path}`,
    {
      ...init,
      headers: { ...githubHeaders(config.token), ...init?.headers },
      signal: init?.signal ?? AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) {
    throw new Error(`GitHub Actions request failed (HTTP ${response.status}).`);
  }
  return (await response.json()) as T;
}

export async function getPlayStoreWorkflowRun(
  runId: string,
): Promise<PlayStoreWorkflowRun | null> {
  if (!/^\d{1,24}$/.test(runId)) return null;
  const config = githubConfig();
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/actions/runs/${encodeURIComponent(runId)}`,
    {
      headers: githubHeaders(config.token),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`GitHub could not verify the workflow run (HTTP ${response.status}).`);
  }
  const run = parsePlayStoreWorkflowRun(await response.json());
  if (!run || !isPlayStoreWorkflowRun(run)) {
    throw new Error("The selected GitHub run is not the Play Store package workflow.");
  }
  return run;
}

export async function listPlayStoreWorkflowRuns(): Promise<
  PlayStoreWorkflowRun[]
> {
  const config = githubConfig();
  const payload = await fetchGitHubJson<{ workflow_runs?: unknown[] }>(
    config,
    "/actions/workflows/playstore-package.yml/runs?event=repository_dispatch&per_page=100",
  );
  return (payload.workflow_runs ?? [])
    .map(parsePlayStoreWorkflowRun)
    .filter((run): run is PlayStoreWorkflowRun =>
      Boolean(run && isPlayStoreWorkflowRun(run)),
    );
}

export async function getPlayStoreWorkflowFailureStep(
  runId: string,
): Promise<string | null> {
  if (!/^\d{1,24}$/.test(runId)) return null;
  const config = githubConfig();
  const payload = await fetchGitHubJson<{ jobs?: unknown[] }>(
    config,
    `/actions/runs/${encodeURIComponent(runId)}/jobs?per_page=100`,
  );

  for (const jobValue of payload.jobs ?? []) {
    if (!jobValue || typeof jobValue !== "object") continue;
    const steps = (jobValue as Record<string, unknown>).steps;
    if (!Array.isArray(steps)) continue;
    const failedStep = steps.find(
      (step) =>
        step &&
        typeof step === "object" &&
        (step as Record<string, unknown>).conclusion === "failure",
    ) as Record<string, unknown> | undefined;
    if (typeof failedStep?.name === "string") return failedStep.name;
  }
  return null;
}

export async function findPlayStoreWorkflowRun(options: {
  runId?: string | null;
  buildAttemptId?: string | null;
  ticketCreatedAt?: Date | null;
}): Promise<PlayStoreWorkflowRun | null> {
  if (options.runId) {
    const run = await getPlayStoreWorkflowRun(options.runId);
    if (!run) {
      throw new Error("The saved GitHub workflow run no longer exists.");
    }
    return run;
  }

  const runs = await listPlayStoreWorkflowRuns();

  if (options.buildAttemptId) {
    const expectedTitle = `Prepare Play Store package ${options.buildAttemptId}`;
    const matches = runs.filter((run) => run.displayTitle === expectedTitle);
    if (matches.length > 1) {
      throw new Error("More than one GitHub run matched this build attempt.");
    }
    return matches[0] ?? null;
  }

  if (options.ticketCreatedAt) {
    const start = options.ticketCreatedAt.getTime() - 15_000;
    const end = options.ticketCreatedAt.getTime() + 2 * 60_000;
    const matches = runs.filter((run) => {
      const created = Date.parse(run.createdAt);
      return Number.isFinite(created) && created >= start && created <= end;
    });
    if (matches.length > 1) {
      throw new Error("More than one GitHub run could match this older build.");
    }
    return matches[0] ?? null;
  }
  return null;
}

export async function requestPlayStoreWorkflowCancellation(
  runId: string,
): Promise<{ kind: "requested" | "completed"; run: PlayStoreWorkflowRun }> {
  const run = await getPlayStoreWorkflowRun(runId);
  if (!run) throw new Error("The GitHub workflow run could not be found.");
  if (run.status === "completed") return { kind: "completed", run };

  const config = githubConfig();
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/actions/runs/${encodeURIComponent(runId)}/cancel`,
    {
      method: "POST",
      headers: githubHeaders(config.token),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (response.ok) return { kind: "requested", run };

  if (response.status === 409 || response.status === 422) {
    const latest = await getPlayStoreWorkflowRun(runId);
    if (latest?.status === "completed") {
      return { kind: "completed", run: latest };
    }
  }
  throw new Error(`GitHub could not stop the workflow (HTTP ${response.status}).`);
}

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

  const { token, owner, repo } = githubConfig();
  const response = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/dispatches`,
    {
      method: "POST",
      headers: githubHeaders(token),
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
