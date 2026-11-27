---
name: Northflank workspace builds
description: Type and build environment quirks when the complete pnpm workspace is built outside Replit.
---

Keep production host builds scoped to the deployable API and website; run full-workspace checks separately. Vite configs must tolerate missing `PORT` and `BASE_PATH` during builds while allowing platform-provided values at runtime.

The user confirms that Git pushes automatically start the existing Northflank website build. Preserve that push-triggered flow; a separate manual API token workflow is optional and must not replace it.

**Why:** The user expects the existing Northflank build to start automatically whenever a new Git commit is pushed.

**How to apply:** Treat each relevant push as a production-build trigger. Do not require `NORTHFLANK_API_TOKEN` for the existing automatic flow, and confirm before pushing changes that would start another external build.

Do not downgrade shared React types to fix a peer `Ref` conflict. A clean external install can resolve `react-day-picker` against a different React type version than a warm local dependency tree, so bridge that incompatibility at the affected component boundary in each shipped UI copy.

**Why:** Northflank's clean build exposed a React ref type split in the actual website even though local typechecking passed; a global type downgrade had previously caused unrelated mobile and UI type errors. The production deployment should not build preview-only or Expo services.

**How to apply:** Verify the same production build command with a clean lockfile install, keep host-independent Vite defaults, scope it to deployed web/API packages, and use narrow ref compatibility assertions rather than changing workspace-wide React type versions.

Northflank's Node buildpack also needs a root-level start process declaration; a successful image build alone does not mean the app can run. For a single-service deployment, the process must serve both the API and the built SPA on the same host-provided port, with a portable default when `PORT` is absent.

**Why:** The service built successfully but its container repeatedly exited because the buildpack found no default process command.

**How to apply:** Confirm the root package exposes a start command, the service routes to the app's listening port (default 8080), and the HTTP health check uses `/api/healthz` before treating a build as live.

If Northflank marks a build crashed while its Logs tab reports a logs-backend connection failure, treat the failure reason as unknown; Events may only show scheduling and builder startup. Verify the exact commit with a production build and isolated health check before changing application code.

**Why:** A recent build was marked crashed, but Northflank could not retrieve its logs; local build, focused tests, and an isolated startup check passed, so the remote cause was not established.

**How to apply:** Record what Events actually shows, avoid presenting an old runtime error as the new cause, and wait for current process output or a termination event before attributing the crash.
