import { logger } from "./logger";
import {
  buildEstimateMinutesFromEnv,
  estimateBuildMinutesFromRecentDurations,
  type BuildEstimate,
} from "./build-estimate";

export type BuildDispatchPayload = {
  pin: string;
  buildRequestedAt: string;
  app: {
    appName: string;
    websiteUrl: string;
    themeColor: string;
    applicationId: string;
    logoUrl: string | null;
    selectedLanguages: string[];
    defaultLanguage: string;
    enablePullToRefresh: boolean;
    enableBackToTop: boolean;
  };
  callbacks: {
    artifactUploadUrl: string;
    startedUrl: string;
    completeUrl: string;
    failedUrl: string;
  };
};

export type ApkWorkflowRun = {
  id: string;
  path: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  startedAt: string | null;
  updatedAt: string;
  displayTitle: string;
};

export type ApkWorkflowProgress = {
  runStatus: string;
  conclusion: string | null;
  completedSteps: number;
  totalSteps: number;
  currentStep: string | null;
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
    enablePullToRefresh: boolean;
    enableBackToTop: boolean;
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
  startedAt: string | null;
  updatedAt: string;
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
    startedAt:
      typeof run.run_started_at === "string" ? run.run_started_at : null,
    updatedAt:
      typeof run.updated_at === "string" ? run.updated_at : run.created_at,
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

function parseApkWorkflowRun(value: unknown): ApkWorkflowRun | null {
  if (!value || typeof value !== "object") return null;
  const run = value as Record<string, unknown>;
  if (
    (typeof run.id !== "number" && typeof run.id !== "string") ||
    typeof run.status !== "string" ||
    typeof run.path !== "string" ||
    typeof run.created_at !== "string" ||
    typeof run.updated_at !== "string" ||
    typeof run.display_title !== "string"
  ) {
    return null;
  }
  return {
    id: String(run.id),
    path: run.path,
    status: run.status,
    conclusion: typeof run.conclusion === "string" ? run.conclusion : null,
    createdAt: run.created_at,
    startedAt: typeof run.run_started_at === "string" ? run.run_started_at : null,
    updatedAt: run.updated_at,
    displayTitle: run.display_title,
  };
}

export async function listApkWorkflowRuns(): Promise<ApkWorkflowRun[]> {
  const config = githubConfig();
  const payload = await fetchGitHubJson<{ workflow_runs?: unknown[] }>(
    config,
    "/actions/workflows/build.yml/runs?event=repository_dispatch&per_page=100",
  );
  return (payload.workflow_runs ?? [])
    .map(parseApkWorkflowRun)
    .filter(
      (run): run is ApkWorkflowRun =>
        run !== null &&
        run.path.split("@", 1)[0] === ".github/workflows/build.yml",
    );
}

export function findMatchingApkWorkflowRun(
  runs: ApkWorkflowRun[],
  options: {
    pin: string;
    runId?: string | null;
    dispatchedAt?: number | null;
    requestedAt: number;
  },
): ApkWorkflowRun | null {
  if (options.runId) {
    return runs.find((run) => run.id === options.runId) ?? null;
  }

  const expectedTitles = new Set([
    `Native Android APK build for PIN ${options.pin}`,
    `Build APK for PIN ${options.pin}`,
  ]);
  const referenceTime = options.dispatchedAt ?? options.requestedAt;
  const matching = runs
    .filter((run) => {
      const createdAt = Date.parse(run.createdAt);
      return (
        expectedTitles.has(run.displayTitle) &&
        Number.isFinite(createdAt) &&
        createdAt >= referenceTime - 90_000
      );
    })
    .sort(
      (left, right) =>
        Date.parse(right.createdAt) - Date.parse(left.createdAt),
    );
  return matching[0] ?? null;
}

export async function getApkWorkflowRun(
  runId: string,
): Promise<ApkWorkflowRun | null> {
  if (!/^\d{1,24}$/.test(runId)) return null;
  const config = githubConfig();
  const payload = await fetchGitHubJson<unknown>(
    config,
    `/actions/runs/${encodeURIComponent(runId)}`,
  );
  const run = parseApkWorkflowRun(payload);
  if (!run || run.path.split("@", 1)[0] !== ".github/workflows/build.yml") {
    return null;
  }
  return run;
}

const APK_BUILD_HISTORY_CACHE_MS = 5 * 60_000;
let apkBuildEstimateCache:
  | { expiresAt: number; value: BuildEstimate }
  | undefined;

export async function getApkBuildEstimate(): Promise<BuildEstimate> {
  if (apkBuildEstimateCache && apkBuildEstimateCache.expiresAt > Date.now()) {
    return apkBuildEstimateCache.value;
  }

  const fallback = buildEstimateMinutesFromEnv();
  try {
    const runs = await listApkWorkflowRuns();
    const recentDurations = runs
      .filter(
        (run) =>
          run.status === "completed" &&
          run.conclusion === "success" &&
          run.startedAt !== null &&
          run.displayTitle.startsWith("Native Android APK build"),
      )
      .sort(
        (left, right) =>
          Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
      )
      .map((run) => {
        const duration =
          (Date.parse(run.updatedAt) - Date.parse(run.startedAt!)) / 60_000;
        return Number.isFinite(duration) && duration > 0 ? duration : null;
      })
      .filter((duration): duration is number => duration !== null)
      .slice(0, 7);

    const value = estimateBuildMinutesFromRecentDurations(
      recentDurations,
      fallback,
      0,
    );
    apkBuildEstimateCache = {
      expiresAt: Date.now() + APK_BUILD_HISTORY_CACHE_MS,
      value,
    };
    return value;
  } catch (error) {
    logger.warn(
      { err: error },
      "Could not calculate the APK estimate from recent successful builds",
    );
    const value = {
      ...estimateBuildMinutesFromRecentDurations([], fallback, 0),
      source: "github_unavailable" as const,
    };
    apkBuildEstimateCache = {
      expiresAt: Date.now() + APK_BUILD_HISTORY_CACHE_MS,
      value,
    };
    return value;
  }
}

export function parseGitHubWorkflowProgress(
  runPayload: unknown,
  jobsPayload: unknown,
): ApkWorkflowProgress | null {
  const run = parseApkWorkflowRun(runPayload);
  if (!run || run.path.split("@", 1)[0] !== ".github/workflows/build.yml") {
    return null;
  }

  const jobs = (jobsPayload as { jobs?: unknown[] } | null)?.jobs;
  const steps = Array.isArray(jobs)
    ? jobs.flatMap((jobValue) => {
        if (!jobValue || typeof jobValue !== "object") return [];
        const candidateSteps = (jobValue as { steps?: unknown[] }).steps;
        return Array.isArray(candidateSteps) ? candidateSteps : [];
      })
    : [];
  const validSteps = steps.filter(
    (step): step is Record<string, unknown> =>
      Boolean(step) && typeof step === "object",
  );
  const completedSteps = validSteps.filter(
    (step) =>
      step.status === "completed" ||
      (typeof step.conclusion === "string" && step.conclusion.length > 0),
  ).length;
  const activeStep = validSteps.find((step) => step.status === "in_progress");
  const currentStep =
    typeof activeStep?.name === "string"
      ? activeStep.name.slice(0, 120)
      : null;

  return {
    runStatus: run.status,
    conclusion: run.conclusion,
    completedSteps,
    totalSteps: validSteps.length,
    currentStep,
  };
}

const APK_WORKFLOW_PROGRESS_CACHE_MS = 15_000;
const apkWorkflowProgressCache = new Map<
  string,
  { expiresAt: number; value: ApkWorkflowProgress | null }
>();

export async function getApkWorkflowProgress(
  runId: string,
): Promise<ApkWorkflowProgress | null> {
  if (!/^\d{1,24}$/.test(runId)) return null;
  const cached = apkWorkflowProgressCache.get(runId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const config = githubConfig();
  const runPayload = await fetchGitHubJson<unknown>(
    config,
    `/actions/runs/${encodeURIComponent(runId)}`,
    { signal: AbortSignal.timeout(6_000) },
  );
  const run = parseApkWorkflowRun(runPayload);
  if (!run || run.path.split("@", 1)[0] !== ".github/workflows/build.yml") {
    apkWorkflowProgressCache.set(runId, {
      expiresAt: Date.now() + APK_WORKFLOW_PROGRESS_CACHE_MS,
      value: null,
    });
    return null;
  }

  let jobsPayload: unknown = { jobs: [] };
  if (run.status !== "queued") {
    jobsPayload = await fetchGitHubJson<unknown>(
      config,
      `/actions/runs/${encodeURIComponent(runId)}/jobs?per_page=100`,
      { signal: AbortSignal.timeout(6_000) },
    );
  }
  const value = parseGitHubWorkflowProgress(runPayload, jobsPayload);
  apkWorkflowProgressCache.set(runId, {
    expiresAt: Date.now() + APK_WORKFLOW_PROGRESS_CACHE_MS,
    value,
  });
  return value;
}

export function parseGitHubWorkflowFailedSteps(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];

  const jobs = (payload as { jobs?: unknown[] }).jobs;
  if (!Array.isArray(jobs)) return [];
  const failures: string[] = [];
  for (const jobValue of jobs) {
    if (!jobValue || typeof jobValue !== "object") continue;
    const job = jobValue as { name?: unknown; steps?: unknown[] };
    if (typeof job.name !== "string" || !Array.isArray(job.steps)) continue;
    for (const stepValue of job.steps) {
      if (!stepValue || typeof stepValue !== "object") continue;
      const step = stepValue as { name?: unknown; conclusion?: unknown };
      if (
        typeof step.name === "string" &&
        (step.conclusion === "failure" || step.conclusion === "cancelled")
      ) {
        failures.push(
          `${job.name.slice(0, 100)} — ${step.name.slice(0, 120)} (${step.conclusion})`,
        );
      }
    }
  }
  return failures.slice(0, 12);
}

export async function getWorkflowFailedSteps(runId: string): Promise<string[]> {
  if (!/^\d{1,24}$/.test(runId)) return [];
  const config = githubConfig();
  const payload = await fetchGitHubJson<unknown>(
    config,
    `/actions/runs/${encodeURIComponent(runId)}/jobs?per_page=100`,
    { signal: AbortSignal.timeout(8_000) },
  );
  return parseGitHubWorkflowFailedSteps(payload);
}

export type GitHubActionsCapacity = {
  includedMinutes: number | null;
  usedMinutes: number | null;
  remainingMinutes: number | null;
  estimatedApkBuilds: number | null;
  estimatedAabBuilds: number | null;
  apkAverageMinutes: number;
  aabAverageMinutes: number;
  maxParallelBuilds: number;
  source: "account_billing" | "repository_estimate" | "unavailable";
  scope: "account" | "repository" | "unavailable";
  unlimited: boolean;
  note: string;
  billingUrl: string;
};

const ACTIONS_CAPACITY_CACHE_MS = 60_000;
let actionsCapacityCache:
  | { expiresAt: number; value: GitHubActionsCapacity }
  | undefined;

function positiveMinutes(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : fallback;
}

function averageWorkflowMinutes(
  values: Array<{ startedAt: string | null; updatedAt: string }>,
  fallback: number,
  now: number,
): number {
  const durations = values
    .map((run) => {
      const started = run.startedAt ? Date.parse(run.startedAt) : Number.NaN;
      const ended = Date.parse(run.updatedAt);
      if (!Number.isFinite(started) || !Number.isFinite(ended) || ended <= started) {
        return null;
      }
      return Math.max(1, Math.ceil((Math.min(ended, now) - started) / 60_000));
    })
    .filter((value): value is number => value !== null)
    .slice(0, 20);
  if (!durations.length) return fallback;
  return Math.max(
    1,
    Math.ceil(durations.reduce((total, duration) => total + duration, 0) / durations.length),
  );
}

export async function getGitHubActionsCapacity(
  allowanceMinutes = 2_000,
): Promise<GitHubActionsCapacity> {
  const configuredIncludedMinutes = positiveMinutes(
    String(allowanceMinutes),
    2_000,
  );
  if (
    actionsCapacityCache &&
    actionsCapacityCache.expiresAt > Date.now() &&
    actionsCapacityCache.value.includedMinutes === configuredIncludedMinutes
  ) {
    return actionsCapacityCache.value;
  }
  const billingUrl = "https://github.com/settings/billing/usage";
  const maxParallel = positiveMinutes(
    process.env.GITHUB_APK_BUILD_CONCURRENCY,
    2,
  );
  const apkFallback = positiveMinutes(
    process.env.BUILD_ESTIMATE_MINUTES,
    60,
  );
  const aabFallback = positiveMinutes(
    process.env.PLAY_STORE_BUILD_ESTIMATE_MINUTES,
    60,
  );
  const requestedParallelBuilds = positiveMinutes(
    process.env.GITHUB_APK_BUILD_CONCURRENCY,
    2,
  );
  const maxParallelBuilds =
    requestedParallelBuilds >= 1 && requestedParallelBuilds <= 4
      ? requestedParallelBuilds
      : 2;

  try {
    const [apkRuns, playStoreRuns] = await Promise.all([
      listApkWorkflowRuns(),
      listPlayStoreWorkflowRuns(),
    ]);
    const config = githubConfig();
    const repository = await fetchGitHubJson<{
      private?: boolean;
      owner?: { type?: string; id?: number; login?: string };
    }>(config, "");
    const isPublicRepository = repository.private === false;
    let accountUsageMinutes: number | null = null;
    let accountUsageAvailable = false;
    const owner = repository.owner;
    if (owner?.login) {
      const nowForBilling = new Date();
      const query = new URLSearchParams({
        year: String(nowForBilling.getUTCFullYear()),
        month: String(nowForBilling.getUTCMonth() + 1),
        product: "Actions",
      });
      const endpoint =
        owner.type === "Organization" && owner.id
          ? `https://api.github.com/organizations/${owner.id}/settings/billing/usage/summary?${query}`
          : `https://api.github.com/users/${encodeURIComponent(owner.login)}/settings/billing/usage/summary?${query}`;
      const billingResponse = await fetch(endpoint, {
        headers: githubHeaders(config.token),
        signal: AbortSignal.timeout(15_000),
      });
      if (billingResponse.ok) {
        const billingPayload = (await billingResponse.json()) as {
          usageItems?: Array<{
            product?: string;
            unitType?: string;
            grossQuantity?: number;
          }>;
        };
        const actionsMinutes = (billingPayload.usageItems ?? [])
          .filter(
            (item) =>
              item.product?.toLowerCase() === "actions" &&
              item.unitType?.toLowerCase().includes("minute"),
          )
          .reduce((total, item) => total + Number(item.grossQuantity ?? 0), 0);
        accountUsageMinutes = Math.ceil(actionsMinutes);
        accountUsageAvailable = true;
      }
    }
    const now = Date.now();
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const inCurrentMonth = (createdAt: string) => {
      const created = Date.parse(createdAt);
      return Number.isFinite(created) && created >= monthStart.getTime();
    };
    const apkMonthRuns = apkRuns.filter((run) => inCurrentMonth(run.createdAt));
    const aabMonthRuns = playStoreRuns.filter((run) => inCurrentMonth(run.createdAt));
    const repositoryUsedMinutes = [
      ...apkMonthRuns,
      ...aabMonthRuns,
    ].reduce((total, run) => {
      if (!run.startedAt) return total;
      const started = Date.parse(run.startedAt);
      const ended = run.status === "completed" ? Date.parse(run.updatedAt) : now;
      if (!Number.isFinite(started) || !Number.isFinite(ended) || ended <= started) {
        return total;
      }
      return total + Math.max(1, Math.ceil((ended - started) / 60_000));
    }, 0);
    const includedMinutes = isPublicRepository ? null : configuredIncludedMinutes;
    const usedMinutes = accountUsageAvailable
      ? accountUsageMinutes
      : repositoryUsedMinutes;
    const remainingMinutes =
      includedMinutes === null ? null : Math.max(0, includedMinutes - (usedMinutes ?? 0));
    const apkAverageMinutes = averageWorkflowMinutes(apkRuns, apkFallback, now);
    const aabAverageMinutes = averageWorkflowMinutes(playStoreRuns, aabFallback, now);
    const value: GitHubActionsCapacity = {
      includedMinutes: configuredIncludedMinutes,
      usedMinutes,
      remainingMinutes,
      estimatedApkBuilds:
        remainingMinutes === null ? null : Math.floor(remainingMinutes / apkAverageMinutes),
      estimatedAabBuilds:
        remainingMinutes === null ? null : Math.floor(remainingMinutes / aabAverageMinutes),
      apkAverageMinutes,
      aabAverageMinutes,
      maxParallelBuilds,
      source: accountUsageAvailable ? "account_billing" : "repository_estimate",
      scope: accountUsageAvailable ? "account" : "repository",
      unlimited: isPublicRepository,
      note: isPublicRepository
        ? "This public repository uses standard GitHub-hosted Linux runners, which do not use the private-repository included-minute allowance."
        : accountUsageAvailable
          ? "Account-wide Actions minutes are read from GitHub billing. Build counts are estimates based on recent workflow durations."
          : "GitHub did not provide account-wide billing usage. This estimate counts only this repository; other repositories can share the allowance. Change the configured monthly allowance in this dashboard after a plan change.",
      billingUrl,
    };
    actionsCapacityCache = { expiresAt: now + ACTIONS_CAPACITY_CACHE_MS, value };
    return value;
  } catch (error) {
    logger.warn({ err: error }, "Could not read GitHub Actions run history for capacity estimate");
    const value: GitHubActionsCapacity = {
      includedMinutes: configuredIncludedMinutes,
      usedMinutes: null,
      remainingMinutes: null,
      estimatedApkBuilds: null,
      estimatedAabBuilds: null,
      apkAverageMinutes: apkFallback,
      aabAverageMinutes: aabFallback,
      maxParallelBuilds,
      source: "unavailable",
      scope: "unavailable",
      unlimited: false,
      note: "GitHub Actions run history is unavailable. The allowance is a configured estimate, not a live account balance.",
      billingUrl,
    };
    actionsCapacityCache = { expiresAt: Date.now() + ACTIONS_CAPACITY_CACHE_MS, value };
    return value;
  }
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
