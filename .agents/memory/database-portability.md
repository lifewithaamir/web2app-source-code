---
name: Database portability
description: Durable database setup expectations when WebToApp Cloud moves between Replit and external hosts.
---

Use the standard `DATABASE_URL` setting so the service can move between PostgreSQL providers. For external hosts, prepare the schema idempotently at startup without force-applying destructive changes; if the schema already matches, leave it unchanged. Replit-managed PostgreSQL must continue using Replit's publish/post-merge schema flow. Changing database URLs selects a different database; it does not transfer existing records.

For external PostgreSQL, hold a database advisory lock during schema preparation, skip repeated Drizzle pushes only after the saved schema fingerprint and live table/column/index checks match, and do not accept requests if preparation fails. Never use forced schema pushes to bypass data-loss prompts.

**Why:** External-host startup schema checks previously timed out while the API continued serving, and repeating a full Drizzle inspection on every restart wastes limited CPU. Startup must avoid both broken-schema traffic and unsafe destructive changes.

**How to apply:** Keep the fingerprint derived from Drizzle definitions, verify actual required objects before skipping, and let only the default non-forced schema push apply differences. Replit-managed PostgreSQL remains outside this startup DDL path.

When Linux startup schema synchronization launches `pnpm`/Drizzle, isolate it in a process group and terminate the whole group on timeout. Killing only the package-manager parent can leave child processes running and consuming CPU after the API starts.

**Why:** External-host logs showed the schema-sync process timing out and being force-killed; a parent-only signal does not guarantee its descendants stop.

**How to apply:** Spawn the sync process detached on Linux, send SIGTERM to its process group at timeout, then SIGKILL the group after a short grace period.

**Why:** The user wants the app to run on different hosting providers and initialize a new database without crashing. They explicitly accepted an Aiven-only certificate-verification exception to resolve the provider's current self-signed chain error.

**How to apply:** On a new external host, let startup compare and safely sync the schema. On Replit, do not run startup DDL against the managed database. Require a platform restart after changing environment variables so the connection pool is recreated. Prefer a provider CA with verification enabled. Only when no CA is configured and the hostname is Aiven's, use the explicitly accepted `rejectUnauthorized: false` fallback; never apply that fallback to other providers.

Computed timestamp expressions written with Drizzle `sql<Date>` can still arrive from PostgreSQL as strings; the generic does not convert driver values. Normalize them to `Date` before calling date methods such as `toISOString()`.

**Why:** The admin app list returned HTTP 500 when a `COALESCE` timestamp expression was a string at runtime despite its TypeScript `Date` annotation.

**How to apply:** Apply an explicit Drizzle `.mapWith()` decoder or a runtime-safe timestamp normalizer to computed SQL timestamps, especially `COALESCE` and interval expressions.

The Replit-managed production database is separate from the database used by the active external production host. It can have an older schema and omit live external-host records, so it is not evidence about current production requests or visitor activity.

**Why:** A live external-host request was absent from Replit's production SQL view, whose app-request schema was also older than the deployed service's schema.

**How to apply:** Use Replit production SQL only for Replit-managed data. For live external production state, verify the currently configured database and use an authorized connection or protected app endpoint; do not bypass CAPTCHA or report mirror data as live evidence.

When a bound JavaScript `Date` is used in interval arithmetic inside `GREATEST` or `LEAST`, cast the parameter explicitly to `timestamptz` before adding the interval.

**Why:** Production logs showed PostgreSQL resolving the bound date as an interval, causing `GREATEST` to compare a timestamp with an interval and fail protected admin requests.

**How to apply:** Write the expression as `${date}::timestamptz + interval '…'` when combining a bound date with an interval inside a polymorphic SQL function.
