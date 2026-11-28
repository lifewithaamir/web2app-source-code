---
name: Host-neutral deployments
description: Preserve easy server migration without misleading users or future maintainers.
---

Treat the hosting provider as deployment configuration, not an application dependency. Public policies and product-facing instructions should describe provider roles rather than vendor names. Keep provider-specific adapters optional and backward-compatible; standard builds and starts should use Node.js, pnpm, host-provided `PORT`, and the existing health endpoint.

**Why:** The user wants server replacement to be straightforward and future hosting changes not to make the website's policies or instructions misleading.

**How to apply:** Keep the build/start process provider-neutral, retain the currently configured Git-push deployment trigger unless the user asks to change it, and verify database and object-storage migrations before switching production traffic.
