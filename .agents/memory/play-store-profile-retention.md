---
name: Play Store profile retention
description: Customer PIN/APK expiry is separate from the administrator's short-term Google Play publishing profile.
---

Keep each app's name, URL, selected theme and logo details, logo ratio, and logo available to administrators for up to 14 days after the original request for optional Google Play preparation. Customer PIN/status access and APK storage retain their separate existing expiry rules; after those expire, only administrators may use the retained profile. Remove the profile and its related assets after 14 days, with storage-cap cleanup allowed to remove package ZIPs earlier. Package creation is an admin action and does not publish automatically.

**Why:** The user wants customers to be able to contact the team about Play Store publishing within 14 days, while APK cleanup continues to conserve storage.

**How to apply:** When changing request cleanup, customer access, or package generation, preserve the split between customer expiry and admin-only profile retention.
