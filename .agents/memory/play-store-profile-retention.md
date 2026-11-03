---
name: Play Store profile retention
description: Customer PIN/APK expiry is separate from the administrator's short-term Google Play publishing profile.
---

Keep each app's name, URL, selected theme and logo details, logo ratio, and logo available to administrators for up to 14 days after the original request for optional Google Play preparation. Customer PIN/status access and APK storage retain their separate existing expiry rules; after those expire, only administrators may use the retained profile, and the admin app list should show customer access as expired. Disable Play Store ZIP generation/download once the profile retention deadline passes. A generated Play Store ZIP expires after 3 days if no download starts, or 2 hours after the first download starts. Expiring the ZIP must not remove the 14-day profile; storage-cap cleanup may remove ZIPs earlier. After the profile deadline, remove the profile and related data rather than retaining a tombstone. Package creation is an admin action and does not publish automatically.

Each request's Play Store ZIP is a one-time generation. The admin must enter or confirm the exact package ID before generating it; do not offer regeneration after a package has been created, expired, or removed. An existing PKCS#12 signing key may be provided with its alias and passwords; otherwise generate a new key and include the key and credentials in the private ZIP.

**Why:** The user wants customers to be able to contact the team about Play Store publishing within 14 days, while ZIP and APK files have shorter storage lifetimes. They also want a single package generation per request, with the package ID selected before the first ZIP.

**How to apply:** When changing request cleanup, customer access, or package generation, preserve the split between customer expiry, ZIP expiry, and admin-only profile retention. Enforce profile and ZIP deadlines on the server, surface expired customer access to admins, and keep retrying object deletion failures. Enforce one-time generation on the server as well as in the admin UI.
