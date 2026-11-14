---
name: Customer language scope
description: Product rule for app-request language choices and translation behavior.
---

New app requests should use English for the wrapper controls and should not offer a language selector. The customer's website remains separately served and keeps its existing language, content, and behavior; do not automatically translate it.

**Why:** The user explained that the language selector was intended for website translation, but translation is on hold because bundling languages increases app size and could change the customer site's experience.

**How to apply:** Keep the public request form fixed to English. Preserve the website's own multilingual behavior and avoid changing the unrelated language selector on WebToApp Cloud's website or admin console.
