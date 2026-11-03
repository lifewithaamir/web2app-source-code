---
name: Integration test database safety
description: Prevents API integration tests from leaving test requests or changing settings in a shared database.
---

Run API integration tests against an isolated database, not the customer-facing `DATABASE_URL`. A failed assertion after request creation can leave test rows visible in the admin queue unless the test explicitly tracks and removes them.

**Why:** A request-limit test uses the configured database and can persist a test request if the second submission is unexpectedly accepted.

**How to apply:** Before running API integration tests, confirm the database is disposable and isolated. Make test cleanup track unexpected successful rows and their reserved object keys even when assertions fail. Unique test names prevent collisions, but do not replace cleanup or database isolation.
