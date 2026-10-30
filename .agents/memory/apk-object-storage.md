---
name: APK object storage
description: User-reported database storage allowance and durable APK storage decision.
---

The user reported on 2026-10-30 that their database plan shows about 600 MB of free storage. Keep APK binaries in object storage and use PostgreSQL for object keys, build metadata, and expiry. Cloudflare R2 is the preferred S3-compatible option for Northflank because the API service's local disk is ephemeral across restarts. Verify current provider pricing and account limits before relying on free allowances.

The object-storage cap should be adjustable in the admin dashboard and stored in PostgreSQL; default to 9.5 GB unless the user changes it. Under capacity pressure, remove the oldest APKs with a successful download first, then the oldest not-yet-downloaded APKs. Early eviction immediately invalidates the affected PIN. Use the backend's S3-compatible delete call for exact objects; age-based R2 lifecycle cleanup is not a replacement for per-request expiry.

**Why:** The database space is too limited for large APK binaries, while object storage preserves files independently of API restarts.

**How to apply:** Configure the API with R2's S3 endpoint and `auto` region, scope the access key to the intended dedicated bucket, and migrate all active local objects before changing the production storage driver. Keep a safety margin beneath the provider's account-level allowance; a per-bucket cap cannot see other buckets.
