---
name: APK retention policy
description: Defines app request and file retention before and after the customer downloads an APK.
---

Keep an app request available for up to 73 hours before a successful APK download. After each completed download, reset its expiry to two hours from completion; if the customer downloads again before expiry, the two-hour window starts again. Expiry invalidates customer access and removes the app request, APK, logo, build upload, and associated upload-ticket data. Keep only a permanent keyed PIN reservation so a later lookup still reports “Expired” and the PIN is never reassigned; do not retain the customer profile just to preserve that status.

Storage-capacity cleanup is an explicit exception: when the adjustable object-storage cap is reached, an APK may be deleted early and its PIN invalidated. Prefer apps with a recorded successful download first (oldest successful download first), then the oldest apps that have not been downloaded.

**Why:** The user wants to reduce storage use after customers retrieve their APK while retaining the existing pre-download request window.

**How to apply:** Preserve the 73-hour pre-download lease and the two-hour post-download window during normal operation. Only count completed successful downloads; capacity pressure may shorten the lease, and cleanup should retry stored-object failures and remove related uploads while keeping only the non-reversible PIN reservation.
