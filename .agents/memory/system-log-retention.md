---
name: System log retention and aggregation
description: Three-day retention and database-backed aggregation for server diagnostics.
---

Keep system logs for three days, automatically remove expired entries, and aggregate identical log signatures into one row with an occurrence count and last-seen time. Preserve distinct stack traces and metadata as separate entries.

**Why:** The user requested three-day cleanup and fewer repeated rows after raw request failures produced more than two thousand entries in a day.

**How to apply:** Retain counts and last-seen timestamps during cleanup, keep materially different diagnostics separate, and distinguish Replit development data from the active external production database.
