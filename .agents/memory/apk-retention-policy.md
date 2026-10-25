---
name: APK retention policy
description: Defines app request and file retention before and after the customer downloads an APK.
---

Keep an app request available for up to 73 hours before a successful APK download. After each completed download, reset its expiry to two hours from completion; if the customer downloads again before expiry, the two-hour window starts again. Expiry invalidates the PIN/session and removes the app request, APK, logo, build upload, and associated upload-ticket data.

**Why:** The user wants to reduce storage use after customers retrieve their APK while retaining the existing pre-download request window.

**How to apply:** Preserve the 73-hour pre-download lease and the two-hour post-download window together. Only count completed successful downloads; cleanup should retry stored-object failures and must not leave related unexpired upload tickets behind.
