---
name: Customer language scope
description: Product rule for app-request language choices and translation behavior.
---

New app requests should use English for the generated wrapper controls and should not offer an app-language selector. The customer's website remains separately served and keeps its existing language, content, and behavior; do not automatically translate it.

Keep each generated app name in the language and writing system the user entered; do not translate or transliterate it.

The WebToApp Cloud service website may offer offline, locally bundled translations for its own interface. Do not use remote translation services, and do not apply those translations to submitted customer websites or generated APK controls.

**Why:** The user distinguishes the service website from each customer's website and generated APK: the service interface can be localized with bundled dictionaries, but customer content and wrapper controls must remain untouched. App names may be supplied in any language.

**How to apply:** Keep the generated app wrapper controls in English and pass app names through unchanged in APK/AAB configuration. For WebToApp Cloud interface translations, use local dictionaries that work offline; never translate submitted customer site content.
