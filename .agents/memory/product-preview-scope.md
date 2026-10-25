---
name: Product and APK preview scope
description: Distinguishes the customer-facing WebToApp Cloud website, its illustrative phone mockup, and the internal APK build source.
---

The customer-facing WebToApp Cloud product is one website. The phone shown in its branding and APK configuration form is an illustrative mockup, not a real APK preview. The separate Expo source is used by GitHub Actions to compile customer APKs and must be preserved for that build path.

For generated APKs, native wrapper controls follow the selected default language's direction (RTL for Arabic and Urdu, LTR otherwise). The embedded customer website keeps its own HTML/CSS direction and must not be forcibly changed by the wrapper.

**Why:** The user clarified that the mock phone is only a simple visual preview and chose to apply RTL/LTR to native wrapper controls while leaving customer-owned website layout intact. Treating the Expo source as a second customer-facing app could confuse users or lead to removing build-critical code.

**How to apply:** Keep the website as the public product. Describe the form's phone mockup as illustrative, treat Expo as internal APK build infrastructure, and use the selected app language for native shell direction without overriding the website's own direction.
