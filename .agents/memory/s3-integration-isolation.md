---
name: S3 integration isolation
description: Prevent S3-compatible storage integration tests from reaching the configured R2 account.
---

Integration tests that configure `S3_*` fixtures can still use real Cloudflare storage if the process inherits `R2_*` variables, because runtime configuration prefers `R2_*` over `S3_*`.

**Why:** this project uses Cloudflare R2 in the Replit environment, while integration tests expect all S3 operations to stay inside a local test server.

**How to apply:** before exercising S3 storage in tests, temporarily clear or override all relevant `R2_*` settings, point `S3_ENDPOINT` at the test server, then restore the original environment.
