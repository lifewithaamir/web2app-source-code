---
name: Portable pnpm builds
description: Keep clean installs consistent across hosting providers.
---

Pin the package-manager version and explicitly approve required dependency install scripts. Do not rely on a hosting provider's default package-manager release or a legacy install-script allowlist.

**Why:** Clean installs on different hosts can select different package-manager releases, which may change whether native/build dependencies are allowed to run.

**How to apply:** Keep the root `packageManager` version pinned, use the current `allowBuilds` configuration, and verify deployments with `pnpm install --frozen-lockfile`.
