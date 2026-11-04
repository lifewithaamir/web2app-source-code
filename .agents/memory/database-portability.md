---
name: Database portability
description: Durable database setup expectations when WebToApp Cloud moves between Replit and external hosts.
---

Use the standard `DATABASE_URL` setting so the service can move between PostgreSQL providers. For external hosts, prepare the schema idempotently at startup without force-applying destructive changes; if the schema already matches, leave it unchanged. Replit-managed PostgreSQL must continue using Replit's publish/post-merge schema flow. Changing database URLs selects a different database; it does not transfer existing records.

For external PostgreSQL, hold a database advisory lock during schema preparation, skip repeated Drizzle pushes only after the saved schema fingerprint and live table/column/index checks match, and do not accept requests if preparation fails. Never use forced schema pushes to bypass data-loss prompts.

**Why:** Northflank startup schema checks previously timed out while the API continued serving, and repeating a full Drizzle inspection on every restart wastes limited CPU. Startup must avoid both broken-schema traffic and unsafe destructive changes.

**How to apply:** Keep the fingerprint derived from Drizzle definitions, verify actual required objects before skipping, and let only the default non-forced schema push apply differences. Replit-managed PostgreSQL remains outside this startup DDL path.

When Linux startup schema synchronization launches `pnpm`/Drizzle, isolate it in a process group and terminate the whole group on timeout. Killing only the package-manager parent can leave child processes running and consuming CPU after the API starts.

**Why:** Northflank logs showed the schema-sync process timing out and being force-killed; a parent-only signal does not guarantee its descendants stop.

**How to apply:** Spawn the sync process detached on Linux, send SIGTERM to its process group at timeout, then SIGKILL the group after a short grace period.

**Why:** The user wants the app to run on different hosting providers and initialize a new database without crashing. They explicitly accepted an Aiven-only certificate-verification exception to resolve the provider's current self-signed chain error.

**How to apply:** On a new external host, let startup compare and safely sync the schema. On Replit, do not run startup DDL against the managed database. Require a platform restart after changing environment variables so the connection pool is recreated. Prefer a provider CA with verification enabled. Only when no CA is configured and the hostname is Aiven's, use the explicitly accepted `rejectUnauthorized: false` fallback; never apply that fallback to other providers.

Computed timestamp expressions written with Drizzle `sql<Date>` can still arrive from PostgreSQL as strings; the generic does not convert driver values. Normalize them to `Date` before calling date methods such as `toISOString()`.

**Why:** The admin app list returned HTTP 500 when a `COALESCE` timestamp expression was a string at runtime despite its TypeScript `Date` annotation.

**How to apply:** Apply an explicit Drizzle `.mapWith()` decoder or a runtime-safe timestamp normalizer to computed SQL timestamps, especially `COALESCE` and interval expressions.

When a bound JavaScript `Date` is used in interval arithmetic inside `GREATEST` or `LEAST`, cast the parameter explicitly to `timestamptz` before adding the interval.

**Why:** Northflank production logs showed PostgreSQL resolving the bound date as an interval, causing `GREATEST` to compare a timestamp with an interval and fail every protected admin request.

**How to apply:** Write the expression as `${date}::timestamptz + interval '…'` when combining a bound date with an interval inside a polymorphic SQL function.
