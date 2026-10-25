---
name: Pino test bundles
description: Avoid output collisions when bundling the API app for in-process integration tests.
---

When bundling the API app with `esbuild-plugin-pino`, the plugin adds Pino worker entrypoints alongside the app. A fixed output name causes collisions or unexpected filenames; use a named output pattern such as `[name]`.

**Why:** the plugin's extra outputs are easy to miss when creating an isolated bundle for tests, and static names prevent the integration harness from loading the app.

**How to apply:** when a test needs to bundle the API app in-process, mirror the regular build's Pino plugin and use `outdir` with distinct entry names.
