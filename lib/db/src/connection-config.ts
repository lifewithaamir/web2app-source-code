import type { ConnectionOptions } from "node:tls";

const SSL_QUERY_OPTIONS = new Set([
  "sslmode",
  "sslrootcert",
  "sslcert",
  "sslkey",
]);

function readDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const url = env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL, ensure the database is provisioned");
  }
  return url;
}

function readCaCertificate(env: NodeJS.ProcessEnv): string | undefined {
  const ca = env.DATABASE_SSL_CA?.replace(/\\n/g, "\n").trim();
  return ca || undefined;
}

function removeSslQueryOptions(databaseUrl: string): string {
  const parsed = new URL(databaseUrl);
  for (const key of [...parsed.searchParams.keys()]) {
    if (SSL_QUERY_OPTIONS.has(key.toLowerCase())) {
      parsed.searchParams.delete(key);
    }
  }
  return parsed.toString();
}

function getConnectionSettings(
  databaseUrl: string,
  env: NodeJS.ProcessEnv,
): { connectionString: string; ssl?: ConnectionOptions } {
  const ca = readCaCertificate(env);
  if (ca) {
    return {
      connectionString: removeSslQueryOptions(databaseUrl),
      ssl: {
        ca,
        rejectUnauthorized: true,
      },
    };
  }

  const hostname = new URL(databaseUrl).hostname.toLowerCase();
  if (hostname === "aivencloud.com" || hostname.endsWith(".aivencloud.com")) {
    return {
      connectionString: removeSslQueryOptions(databaseUrl),
      ssl: { rejectUnauthorized: false },
    };
  }

  return { connectionString: databaseUrl };
}

export function getPoolConnectionOptions(
  env: NodeJS.ProcessEnv = process.env,
): { connectionString: string; ssl?: ConnectionOptions } {
  const databaseUrl = readDatabaseUrl(env);
  return getConnectionSettings(databaseUrl, env);
}

export function getDrizzleDatabaseCredentials(
  env: NodeJS.ProcessEnv = process.env,
):
  | { url: string }
  | {
      host: string;
      port?: number;
      user?: string;
      password?: string;
      database: string;
      ssl: ConnectionOptions;
    } {
  const databaseUrl = readDatabaseUrl(env);
  const settings = getConnectionSettings(databaseUrl, env);
  if (!settings.ssl) return { url: settings.connectionString };
  const parsed = new URL(settings.connectionString);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  if (!parsed.hostname || !database) {
    throw new Error("DATABASE_URL must include a database host and database name");
  }

  return {
    host: parsed.hostname,
    ...(parsed.port ? { port: Number(parsed.port) } : {}),
    ...(parsed.username
      ? { user: decodeURIComponent(parsed.username) }
      : {}),
    ...(parsed.password
      ? { password: decodeURIComponent(parsed.password) }
      : {}),
    database,
    ssl: settings.ssl,
  };
}
