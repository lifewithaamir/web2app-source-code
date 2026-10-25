---
name: Northflank workspace builds
description: Type and build environment quirks when the complete pnpm workspace is built outside Replit.
---

Keep production host builds scoped to the deployable API and website; run full-workspace checks separately. Vite configs must tolerate missing `PORT` and `BASE_PATH` during builds while allowing platform-provided values at runtime.

Do not downgrade shared React types to fix a peer `Ref` conflict. A clean external install can resolve `react-day-picker` against a different React type version than a warm local dependency tree, so bridge that incompatibility at the affected component boundary in each shipped UI copy.

**Why:** Northflank's clean build exposed a React ref type split in the actual website even though local typechecking passed; a global type downgrade had previously caused unrelated mobile and UI type errors. The production deployment should not build preview-only or Expo services.

**How to apply:** Verify the same production build command with a clean lockfile install, keep host-independent Vite defaults, scope it to deployed web/API packages, and use narrow ref compatibility assertions rather than changing workspace-wide React type versions.
