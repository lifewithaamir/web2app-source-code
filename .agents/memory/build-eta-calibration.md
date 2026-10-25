---
name: Build ETA calibration
description: How to keep WebToApp Cloud's customer-facing APK build estimate credible.
---

Keep the customer-facing build estimate configurable and approximate, not a completion guarantee. For queue messaging, estimate wait as the active FIFO queue number multiplied by the configured per-build estimate. The initial 25-minute baseline was rounded up from seven successful GitHub Actions runs checked on 2026-10-25 (median about 23m38s; range 19–26 minutes). These were workflow runs, not customer `repository_dispatch` runs.

**Why:** GitHub queue time, runner concurrency, and customer-request upload/callback steps can differ from observed push-triggered runs, so the queue-based result must remain an estimate rather than a promised completion time.

**How to apply:** Before changing the default, compare recent successful customer-triggered run durations; keep queue position and configured duration aligned, and retain wording that actual times can vary.
