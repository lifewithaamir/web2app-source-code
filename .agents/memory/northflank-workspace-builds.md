---
name: Northflank workspace builds
description: Type and build environment quirks when the complete pnpm workspace is built outside Replit.
---

Keep React peer type versions aligned with each runtime where possible, but do not downgrade the shared workspace catalog to fix one cross-package `Ref` conflict: this can break React Native and chart typings elsewhere. Prefer a narrowly scoped compatibility fix at the component boundary after confirming the rest of the workspace's versions.

Vite configs for artifacts that participate in the root build must tolerate missing `PORT` and `BASE_PATH` during build; platform-provided values should still take precedence at runtime. The root build also runs Expo, so a local Vite preview occupying Metro's default port can cause a false build failure; stop conflicting preview workflows during full-build verification and restart them afterward.

**Why:** Northflank's clean build surfaced a React 19.1/19.2 peer type conflict and no `PORT`/`BASE_PATH`; a global type downgrade introduced unrelated mobile and UI type errors. A local root build also collided with the mockup preview on Metro's port.

**How to apply:** Fix reported React peer type mismatches narrowly, keep Vite build defaults for host-independent builds, and run the root build without an active dev server occupying Expo's Metro port.
