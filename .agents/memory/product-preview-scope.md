---
name: Product and APK preview scope
description: Distinguishes the customer-facing WebToApp Cloud website, its illustrative phone mockup, and the internal APK build source.
---

The customer-facing WebToApp Cloud product is one website. The phone shown in its branding and APK configuration form is an illustrative mockup, not a real APK preview. The separate Expo source is used by GitHub Actions to compile customer APKs and must be preserved for that build path.

For generated APKs, native wrapper controls follow the selected default language's direction (RTL for Arabic and Urdu, LTR otherwise). The embedded customer website keeps its own HTML/CSS direction and must not be forcibly changed by the wrapper.

Theme selection affects the app shell shown around the website preview; it must not recolor or otherwise rewrite the customer's webpage.

Browsers do not reliably expose whether a cross-origin iframe was blocked by the target site's frame policy. Keep a separate manual "Open website" path visible, and use a timeout for slow loads rather than claiming the exact block reason was detected.

For APK startup, begin loading the WebView behind the branded splash instead of waiting on a fixed splash timer. Fade the overlay after the first page load or load failure, so the splash does not delay the network request or remain stuck. Match the native splash background and any padded logo canvas to the selected app theme.

**Why:** The user clarified that the mock phone is only a simple visual preview, chose to apply RTL/LTR to native wrapper controls while leaving customer-owned website layout intact, and asked to preview the actual website body. The selected app theme should not misrepresent the site's own branding. Treating the Expo source as a second customer-facing app could confuse users or lead to removing build-critical code; a fixed splash hold delays startup, and mismatched native/logo backgrounds cause a visible flash.

**How to apply:** Keep the website as the public product. Describe the form's phone mockup as illustrative, treat Expo as internal APK build infrastructure, apply selected theme and language direction only to native shell elements, preserve the website's own document styles and direction, and provide a manual escape link for iframe previews. Start the WebView concurrently with a native-driver splash overlay and dismiss it on load completion or failure; build native splash and padded icon colors from the same selected theme.
