---
name: Expo shared config placement
description: Keep shared JSON imported by Metro inside the mobile artifact.
---

Place shared build/runtime JSON imported by Expo in the mobile artifact. Metro did not resolve a workspace-root JSON file from the mobile app, even though TypeScript, Node, and Vite accepted it.

**Why:** An Android Expo export failed when the mobile config imported a shared file from outside its artifact directory.

**How to apply:** Keep the shared source of truth under `artifacts/mobile` and have web and build-script consumers import it from there.
