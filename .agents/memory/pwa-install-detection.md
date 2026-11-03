---
name: PWA install detection
description: Browser-specific install prompts and installed-state detection for the public PWA.
---

Use the native install prompt when the browser provides it, and offer platform-specific manual instructions otherwise. Hide install UI when the site is running as an installed app and after a successful install event. A normal browser tab cannot universally detect that the same PWA is installed in another browser context; do not promise perfect cross-browser detection or add a permanent local marker that cannot detect uninstalling.

**Why:** Browsers intentionally limit installed-app discovery, and the available install flows differ by platform.

**How to apply:** Keep installation user-initiated, support iOS “Add to Home Screen” instructions, and keep public install UI separate from the admin SPA.
