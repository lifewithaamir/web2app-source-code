const GITHUB_API_VERSION = "2022-11-28";
const REQUEST_TIMEOUT_MS = 15_000;

type GithubArtifact = {
  id: number;
  name: string;
};

function getGithubConfiguration() {
  const token =
    process.env.GITHUB_TOKEN ?? process.env.GITHUB_PERSONAL_ACCESS_TOKEN;
  const repository =
    process.env.GITHUB_REPOSITORY ?? "webtoappcloud/webtoappcloud";
  const [owner, repo, ...extra] = repository.split("/");

  if (!token) {
    throw new Error("GitHub token is not configured for artifact cleanup.");
  }
  if (!owner || !repo || extra.length) {
    throw new Error("GITHUB_REPOSITORY must use the owner/repository format.");
  }

  return {
    token,
    repositoryPath: `${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
  };
}

async function githubRequest(url: string, method: "GET" | "DELETE") {
  const { token } = getGithubConfiguration();
  const response = await fetch(url, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": GITHUB_API_VERSION,
      "User-Agent": "WebToAppCloud-artifact-cleanup",
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (response.status === 404 && method === "DELETE") return null;
  if (!response.ok) {
    throw new Error(`GitHub Actions artifact request failed (${response.status}).`);
  }
  return response;
}

async function deleteArtifact(repositoryPath: string, id: number): Promise<void> {
  const response = await githubRequest(
    `https://api.github.com/repos/${repositoryPath}/actions/artifacts/${id}`,
    "DELETE",
  );
  if (!response || response.status === 204) return;
  throw new Error(`GitHub did not confirm artifact deletion (${response.status}).`);
}

/**
 * Removes an Actions artifact belonging to an expired app. Older app rows
 * have no saved artifact ID, so their unique PIN-based artifact name is used.
 * A failed request is thrown so expiry cleanup can retry without dropping the
 * database row that identifies the artifact.
 */
export async function deleteBuildArtifact(args: {
  pin: string;
  artifactId: string | null;
}): Promise<void> {
  const { repositoryPath } = getGithubConfiguration();
  if (!/^\d{6}$/.test(args.pin)) {
    throw new Error("Cannot clean an artifact for an invalid app PIN.");
  }

  if (args.artifactId) {
    const artifactId = Number(args.artifactId);
    if (!/^\d+$/.test(args.artifactId) || !Number.isSafeInteger(artifactId) || artifactId < 1) {
      throw new Error("Stored GitHub artifact ID is invalid.");
    }
    await deleteArtifact(repositoryPath, artifactId);
    return;
  }

  const artifactName = `web2app-apk-${args.pin}`;
  const artifacts: GithubArtifact[] = [];
  let totalCount = 0;
  let listedCount = 0;
  let page = 1;
  do {
    const query = new URLSearchParams({
      name: artifactName,
      per_page: "100",
      page: String(page),
    });
    const response = await githubRequest(
      `https://api.github.com/repos/${repositoryPath}/actions/artifacts?${query}`,
      "GET",
    );
    if (!response) {
      throw new Error("GitHub did not return an artifact listing.");
    }
    const payload = (await response.json()) as {
      artifacts?: GithubArtifact[];
      total_count?: number;
    };
    const pageArtifacts = Array.isArray(payload.artifacts) ? payload.artifacts : [];
    totalCount = Number.isSafeInteger(payload.total_count)
      ? Number(payload.total_count)
      : listedCount + pageArtifacts.length;
    listedCount += pageArtifacts.length;
    artifacts.push(
      ...pageArtifacts.filter(
        (artifact) =>
          artifact.name === artifactName &&
          Number.isSafeInteger(artifact.id) &&
          artifact.id > 0,
      ),
    );
    page += 1;
  } while (listedCount < totalCount && page <= 101);

  if (listedCount < totalCount) {
    throw new Error("GitHub returned an incomplete artifact list.");
  }
  for (const artifact of artifacts) {
    await deleteArtifact(repositoryPath, artifact.id);
  }
}
