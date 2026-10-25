---
name: Preview and callback URLs
description: Keeps browser uploads usable in local previews while distinguishing them from public GitHub build callbacks.
---

Browser upload endpoints should be able to return same-origin relative URLs when a public host is not configured. GitHub Actions callbacks, by contrast, need a publicly reachable API origin; production deployments must set `PUBLIC_BASE_URL` explicitly. Replit's development domain is only a development fallback.

**Why:** On 2026-10-25, logo upload returned HTTP 500 because URL construction required `PUBLIC_BASE_URL` even for a local same-origin upload. This stopped the request before the app record was created.

**How to apply:** Do not make preview uploads depend on production callback configuration. Verify the public API origin and GitHub dispatch separately before considering the full APK build flow ready.
