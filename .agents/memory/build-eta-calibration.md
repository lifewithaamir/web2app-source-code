---
name: Build ETA calibration
description: How to keep WebToApp Cloud's customer-facing APK build estimate credible.
---

Use the median duration of up to seven recent successful customer APK workflow runs, adding a five-minute buffer once at least three samples are available. After the Android wrapper moves to native, only sample runs explicitly labeled for the native build; do not mix in older React Native/Expo durations. Until three native samples are available, keep the configurable 60-minute fallback and tell customers why it is being used. Hide the wait-time estimate for expected waits of ten minutes or less and keep the PIN screen live instead. Estimate queued requests in runner waves using the configured concurrency; describe all times as approximate, never guaranteed.

**Why:** The user asked for estimates based on recent APK builds with a small safety margin after fixed 25-minute estimates caused long waits. A native-wrapper migration changes workflow duration, so older React Native timings would mislead; very short waits are easier to follow on the live PIN screen.

**How to apply:** Recalibrate only from successful customer-triggered APK runs for the current Android build system, retain the minimum sample threshold and fallback, and keep queue position aligned with active runner concurrency.
