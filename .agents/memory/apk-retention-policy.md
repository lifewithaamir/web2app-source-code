---
name: APK retention policy
description: Defines app request and file retention before and after the customer downloads an APK.
---

Keep an app request available for up to 73 hours before a successful APK download. After each completed download, reset its expiry to two hours from completion; if the customer downloads again before expiry, the two-hour window starts again. Expiry invalidates customer access and removes the app request, APK, logo, build upload, and associated upload-ticket data. Keep only a permanent keyed PIN reservation so a later lookup still reports “Expired” and the PIN is never reassigned; do not retain the customer profile just to preserve that status.

Storage-capacity cleanup is an explicit exception: when the adjustable object-storage cap is reached, an APK may be deleted early and its PIN invalidated. Prefer apps with a recorded successful download first (oldest successful download first), then the oldest apps that have not been downloaded.

Failed APK requests with no meaningful admin action are removed 48 hours after the latest failure. An admin restart clears that deadline; if the retry fails, a new 48-hour window begins. Active or successfully generated Play Store packages keep the existing 14-day profile window, while failed package attempts on a failed app start a fresh 48-hour window. Keep the permanent signing-key vault and three-day system logs separate from failed-request cleanup.

**Why:** The user wants to reduce storage use after APK delivery and asked that inactive failed app data be cleared after 48 hours while PINs remain permanently reserved.

**How to apply:** Preserve the 73-hour pre-download lease and the two-hour post-download window during normal operation. Only count completed successful downloads; capacity pressure may shorten the lease, and cleanup should retry stored-object failures and remove related uploads while keeping only the non-reversible PIN reservation. For failed requests, start the 48-hour deadline on each failure, clear it on an admin restart, honor active/successful Play Store retention, preserve the signing-key vault and three-day system logs, and never reuse the PIN.
