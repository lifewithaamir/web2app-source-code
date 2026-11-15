---
name: Build ETA calibration
description: How to keep WebToApp Cloud's customer-facing APK build estimate credible.
---

Use the median duration of up to seven recent successful customer APK workflow runs, rounded up to whole minutes. Use any available native-build samples; keep the configurable 60-minute fallback only when there are no usable samples or GitHub history is unavailable. Do not mix in older React Native/Expo durations. Estimate queued requests in runner waves using configured concurrency and show estimates even for short builds. Clearly separate actual GitHub step counts from local estimated progress animation; never represent the animation as a live GitHub percentage.

**Why:** The user asked for the next estimate to reflect the recent APK duration; the three-sample threshold and fixed five-minute buffer kept showing 60 minutes despite two recent builds taking about two to two-and-a-half minutes.

**How to apply:** Recalibrate only from successful customer-triggered native APK runs for the current Android build system. Round the median up, retain the fallback for missing history, and label any elapsed-time animation as an estimate while displaying GitHub's actual steps separately.
