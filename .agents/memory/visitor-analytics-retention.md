---
name: Visitor analytics retention
description: Retention policy for visitor analytics to limit database growth.
---

Keep visitor analytics for 90 days, then remove older rows in bounded batches. The dashboard reports daily visitor counts, and the returning-visitor check only looks back 90 days. Keep this policy separate from app-request and Play Store profile retention.

**Why:** The user chose 90-day cleanup to limit database growth while preserving the visitor data the current dashboard and returning-visitor logic use.

**How to apply:** If the visitor lookback changes, update the cleanup cutoff and returning-visitor query together. Do not shorten app-request or Play Store profile retention as part of this policy.
