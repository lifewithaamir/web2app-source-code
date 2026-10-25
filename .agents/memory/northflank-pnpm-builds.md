---
name: Northflank pnpm builds
description: Pin pnpm in this workspace and approve dependency scripts in a way supported by current pnpm releases.
---

Northflank's Heroku Node.js buildpack defaults to pnpm 12.x when the root `package.json` has no `packageManager` field. pnpm 11+ no longer honors the legacy `onlyBuiltDependencies` allowlist; use the `allowBuilds` map instead. pnpm 10.26.1 supports `allowBuilds` and matches the version tested in this workspace.

**Why:** A clean Northflank install failed with `ERR_PNPM_IGNORED_BUILDS` for esbuild even though the older allowlist already named it.

**How to apply:** Pin the tested pnpm release in the root package manifest and declare each dependency whose install script is intentionally approved under `allowBuilds`. Verify with `pnpm install --frozen-lockfile` before triggering a remote build.
