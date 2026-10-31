---
name: Play Store profile retention
description: Customer PIN/APK expiry is separate from the administrator's short-term Google Play publishing profile.
---

Keep each app's name, URL, selected theme and logo details, logo ratio, and logo available to administrators for up to 14 days after the original request for optional Google Play preparation. Customer PIN/status access and APK storage retain their separate existing expiry rules; after those expire, only administrators may use the retained profile. A generated Play Store ZIP expires after 3 days if no download starts, or 2 hours after the first download starts. Expiring the ZIP must not remove the 14-day profile; storage-cap cleanup may remove ZIPs earlier. Package creation is an admin action and does not publish automatically.

**Why:** The user wants customers to be able to contact the team about Play Store publishing within 14 days, while ZIP and APK files have shorter storage lifetimes.

**How to apply:** When changing request cleanup, customer access, or package generation, preserve the split between customer expiry, ZIP expiry, and admin-only profile retention. Enforce ZIP expiry on the server and keep retrying object deletion failures.
