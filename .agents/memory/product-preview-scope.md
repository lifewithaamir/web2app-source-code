---
name: Product and APK preview scope
description: Distinguishes the customer-facing WebToApp Cloud website, its illustrative phone mockup, and the internal APK build source.
---

The customer-facing WebToApp Cloud product is one website. The phone shown in its branding and APK configuration form is an illustrative mockup, not a real APK preview. The separate Expo source is used by GitHub Actions to compile customer APKs and must be preserved for that build path.

**Why:** The user clarified that the mock phone is only a simple visual preview; treating it as a second customer-facing app could confuse users or lead to removing build-critical source.

**How to apply:** Keep the website as the public product. Describe the form's phone mockup as illustrative, and treat the Expo project as internal APK build infrastructure rather than the customer's live app preview.
