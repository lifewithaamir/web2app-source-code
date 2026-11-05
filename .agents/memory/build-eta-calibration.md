---
name: Build ETA calibration
description: How to keep WebToApp Cloud's customer-facing APK build estimate credible.
---

Keep the customer-facing build estimate configurable and approximate, not a completion guarantee. Estimate completion in runner waves: `ceil(queue position / concurrent APK runners) × configured build minutes`. Current APK concurrency is two and the default is 60 minutes per wave. The initial 25-minute baseline was rounded up from seven successful GitHub Actions runs checked on 2026-10-25 (median about 23m38s; range 19–26 minutes). These were workflow runs, not customer `repository_dispatch` runs.

As of 2026-11-04, the visible customer-triggered evidence included a completed build longer than 36 minutes and another still running after 32 minutes. The default was raised to 60 minutes per active queue position; keep it configurable and revisit after collecting more completed customer-run timings.

**Why:** The earlier 25-minute figure understated recent customer build durations and could send users back to check too early.

**How to apply:** Keep queue waves aligned with the configured runner limit and approximate wording; compare actual customer-triggered run durations before lowering the 60-minute default.

**Why:** GitHub queue time, runner concurrency, and customer-request upload/callback steps can differ from observed push-triggered runs, so the queue-based result must remain an estimate rather than a promised completion time.

**How to apply:** Before changing the default, compare recent successful customer-triggered run durations; keep queue position and configured duration aligned, and retain wording that actual times can vary.
