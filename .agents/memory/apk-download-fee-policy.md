---
name: APK download fee policy
description: Global admin setting controls whether APK downloads require payment.
---

APK downloads are free and globally unlocked by default. The App Requests admin page can enable the payment lock globally; when enabled, the existing payment-method, WhatsApp-support, and per-request admin unlock flow applies. Keep the Google Play publishing offer separate and visible in either mode.

**Why:** The user changed the fee policy so customers should not need to pay by default, while retaining a switch to restore the existing payment flow later.

**How to apply:** Enforce the global setting on the server and public status page. In unlocked mode, never show payment instructions or the fee-unlock WhatsApp action; in locked mode, preserve paid per-request unlocks and the current payment process.
