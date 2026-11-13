const expectedUnauthenticatedAdminRequests = new Set([
  "GET /admin/session",
  "POST /admin/session/extend",
  "GET /admin/apps",
  "GET /admin/site-settings",
  "POST /admin/logout",
]);

const expectedScanner404Patterns = [
  /(?:^|\/)wp-admin(?:\/|$)/i,
  /(?:^|\/)wp-login\.php$/i,
  /(?:^|\/)wp-includes\/wlwmanifest\.xml$/i,
  /(?:^|\/)xmlrpc\.php$/i,
  /(?:^|\/)[^/]*\.env$/i,
];

function normalizedRequestPath(path: string): string {
  const normalized = path.toLowerCase().replace(/\/+/g, "/").replace(/\/+$/, "");
  return normalized || "/";
}

export function shouldPersistHttpFailure(input: {
  method: string;
  path: string;
  statusCode: number;
}): boolean {
  const method = input.method.toUpperCase();
  const path = normalizedRequestPath(input.path);

  if (
    input.statusCode === 401 &&
    expectedUnauthenticatedAdminRequests.has(`${method} ${path}`)
  ) {
    return false;
  }

  if (
    input.statusCode === 404 &&
    expectedScanner404Patterns.some((pattern) => pattern.test(path))
  ) {
    return false;
  }

  return true;
}
