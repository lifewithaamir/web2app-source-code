export function shouldSyncExternalDatabaseSchema(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const isReplitRuntime = Boolean(env.REPL_ID || env.REPLIT_ENVIRONMENT);
  if (!isReplitRuntime) return true;

  // Replit owns schema changes for its managed PostgreSQL database. If a
  // Replit-hosted app explicitly points DATABASE_URL at a different database,
  // that external database still needs the external-host bootstrap flow.
  const configuredDatabase = parseDatabaseTarget(env.DATABASE_URL);
  const managedHost = env.PGHOST?.toLowerCase();
  const managedDatabase = env.PGDATABASE?.toLowerCase();
  if (!configuredDatabase || !managedHost || !managedDatabase) return false;

  return (
    configuredDatabase.host !== managedHost ||
    configuredDatabase.database !== managedDatabase
  );
}

function parseDatabaseTarget(
  databaseUrl: string | undefined,
): { host: string; database: string } | null {
  if (!databaseUrl) return null;

  try {
    const parsed = new URL(databaseUrl);
    const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
    if (!parsed.hostname || !database) return null;
    return {
      host: parsed.hostname.toLowerCase(),
      database: database.toLowerCase(),
    };
  } catch {
    return null;
  }
}
