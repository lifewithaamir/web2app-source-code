---
name: GitHub repository dispatch payload limit
description: Keep customer build events accepted by GitHub's repository_dispatch API.
---

Keep repository_dispatch `client_payload` at no more than 10 top-level properties. Group related build settings and callback URLs into nested objects rather than flattening every value.

**Why:** GitHub rejects a dispatch with HTTP 422 when the top-level property limit is exceeded, preventing the APK workflow from starting.

**How to apply:** Keep customer app configuration under `app` and signed upload/completion/failure URLs under `callbacks`; update the workflow expressions and payload tests together whenever the event shape changes.
