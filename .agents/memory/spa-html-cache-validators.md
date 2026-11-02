---
name: SPA HTML cache validators
description: Avoid stale single-page app entry HTML when deployed files use reproducible timestamps.
---

When serving an SPA shell, use content-based validators and disable caching of the HTML entrypoint. Do not rely on file metadata alone when build outputs may share a fixed modification time and unchanged byte length across releases. Missing asset URLs should not fall through to the SPA HTML response.

**Why:** The deployed shell returned `304 Not Modified` for an outdated document that referenced a removed hashed JavaScript bundle, producing a module MIME error and a blank page.

**How to apply:** For production SPA fallback routes, return the current HTML bytes with a content-derived ETag and `no-store`; return a real 404 for missing asset paths.
