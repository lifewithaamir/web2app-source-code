---
name: Product and APK preview scope
description: Distinguishes the customer-facing WebToApp Cloud website, its illustrative phone mockup, and the internal APK build source.
---

The customer-facing WebToApp Cloud product is one website. The phone shown in its branding and APK configuration form is an illustrative mockup, not a real APK preview. In the current repository, both the customer APK workflow and Play Store AAB workflow build from `artifacts/mobile/native-android`, a Java WebView wrapper that does not include Expo modules. The Expo Android project is a separate app/preview path. A historical Play Console binary's source still needs confirmation from its version/build metadata.

Theme selection affects the app shell shown around the website preview; it must not recolor or otherwise rewrite the customer's webpage.

Browsers do not reliably expose whether a cross-origin iframe was blocked by the target site's frame policy. Keep a separate manual "Open website" path visible, and use a timeout for slow loads rather than claiming the exact block reason was detected.

For APK startup, begin loading the WebView behind the branded splash instead of waiting on a fixed splash timer. Fade the overlay after the first page load or load failure, so the splash does not delay the network request or remain stuck. Match the native splash background and any padded logo canvas to the selected app theme.

**Why:** The user clarified that the mock phone is only a simple visual preview and asked to preview the actual website body. Current workflow files point to the Java WebView wrapper for both customer APK and AAB builds; treating the Expo preview app as the production wrapper could lead to fixing the wrong binary. A historical crash still needs its exact build source confirmed.

**How to apply:** Keep the website as the public product and describe the form's phone mockup as illustrative. Follow the current APK/AAB workflow paths when changing build outputs; confirm a historical artifact's version, commit, and build workflow before attributing an Expo crash to the current customer wrapper. Apply the selected theme only to native shell elements, preserve customer-site content and styling, and keep a manual escape link for iframe previews. Start the WebView concurrently with the branded splash and dismiss it on load completion or failure.
