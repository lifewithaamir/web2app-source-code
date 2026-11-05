---
name: GitHub Actions usage visibility
description: How to report remaining GitHub Actions minutes when account billing usage is unavailable.
---

Do not present a repository-history estimate as an exact account-wide balance. The current GitHub credential returned 404 for both the account billing summary and the legacy Actions usage endpoints, so the dashboard must label its fallback as repository-only and warn that other repositories may consume the same allowance. Store the included-minute estimate in the app database with a 2,000-minute default and let admins change it from the dashboard; do not instruct admins to edit an environment variable.

**Why:** Admins need to make plan and capacity decisions from this panel, and an apparently precise but incomplete balance could cause builds to stop unexpectedly.

**How to apply:** Use account scope only after the billing API returns account-level data. Otherwise show repository-only usage and the configured allowance with a visible caveat. When the plan allowance changes, update the persisted dashboard setting and recalculate remaining minutes/build estimates; revisit account access after GitHub plan or permissions changes.
