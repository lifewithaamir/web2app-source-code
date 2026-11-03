---
name: Build callback recovery
description: User-defined recovery behavior for build callbacks during short API restarts.
---

For APK and Google Play package workflows, keep the customer-facing build status normal during a transient API restart. Make three quick callback attempts, then a fourth attempt after an eight-minute wait; the service is expected to recover within five minutes. Do not rerun the Android build merely because a callback failed, and keep this recovery detail out of the customer UI.

**Why:** the user wants builds to survive short server restarts without confusing customers or wasting resources on duplicate APK/AAB builds.

**How to apply:** keep the delayed retry in the GitHub Actions callback delivery path for both success and failure notifications. If a future change introduces a separate build retry, distinguish that from callback delivery and avoid duplicate builds.
