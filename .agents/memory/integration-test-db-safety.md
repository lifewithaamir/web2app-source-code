---
name: Integration test database safety
description: Prevents API integration tests from leaving test requests or changing settings in a shared database.
---

Run API integration tests against an isolated database, not the customer-facing `DATABASE_URL`. A failed assertion after request creation can leave test rows visible in the admin queue unless the test explicitly tracks and removes them.

**Why:** A request-limit test uses the configured database and can persist a test request if the second submission is unexpectedly accepted. Also, Replit's startup schema policy can skip schema setup for local disposable PostgreSQL when runtime markers are present but managed-database host metadata is absent.

**How to apply:** Require an explicit `TEST_DATABASE_URL` and never fall back to `DATABASE_URL`. Before running API integration tests, confirm the target is disposable and isolated; prepare its schema explicitly with the test URL if startup bootstrap skips it. Make test cleanup track unexpected successful rows and reserved object keys even when assertions fail. For queue-driven build tests, run the queue deterministically and release fixture builds after their assertions so unrelated fixtures cannot exhaust the shared concurrency limit. Unique test names prevent collisions, but do not replace cleanup or database isolation.
