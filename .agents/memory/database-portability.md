---
name: Database portability
description: Durable database setup expectations when WebToApp Cloud moves between Replit and external hosts.
---

Use the standard `DATABASE_URL` setting so the service can move between PostgreSQL providers. For external hosts, prepare the schema idempotently at startup without force-applying destructive changes; if the schema already matches, leave it unchanged. Replit-managed PostgreSQL must continue using Replit's publish/post-merge schema flow. Changing database URLs selects a different database; it does not transfer existing records.

**Why:** The user wants the app to run on different hosting providers and initialize a new database without crashing. They explicitly accepted an Aiven-only certificate-verification exception to resolve the provider's current self-signed chain error.

**How to apply:** On a new external host, let startup compare and safely sync the schema. On Replit, do not run startup DDL against the managed database. Require a platform restart after changing environment variables so the connection pool is recreated. Prefer a provider CA with verification enabled. Only when no CA is configured and the hostname is Aiven's, use the explicitly accepted `rejectUnauthorized: false` fallback; never apply that fallback to other providers.
