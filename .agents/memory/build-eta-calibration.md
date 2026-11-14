---
name: Build ETA calibration
description: How to keep WebToApp Cloud's customer-facing APK build estimate credible.
---

Use the median duration of up to five recent successful customer APK workflow runs, adding a five-minute buffer once at least three samples are available. Until then, keep the configurable 60-minute fallback. Estimate queued requests in runner waves using the configured concurrency; describe all times as approximate, never guaranteed.

**Why:** The user asked for estimates based on recent APK builds with a small safety margin after fixed 25-minute estimates caused long waits; failed or unrelated workflow runs are not useful timing samples.

**How to apply:** Recalibrate only from successful customer-triggered APK runs, retain the minimum sample threshold and fallback, and keep queue position aligned with active runner concurrency.
