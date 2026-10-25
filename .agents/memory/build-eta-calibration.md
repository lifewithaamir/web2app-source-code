---
name: Build ETA calibration
description: How to keep WebToApp Cloud's customer-facing APK build estimate credible.
---

Keep the customer-facing build estimate configurable and approximate, not a completion guarantee. The initial 25-minute baseline was rounded up from seven successful GitHub Actions runs checked on 2026-10-25 (median about 23m38s; range 19–26 minutes). These were workflow runs, not customer `repository_dispatch` runs.

**Why:** GitHub queue time and the customer-request upload/callback steps can differ from push-triggered runs, so reusing an observed build time as a promise would mislead customers.

**How to apply:** Before changing the default, compare recent successful customer-triggered run durations and retain wording that explains actual times can vary.
