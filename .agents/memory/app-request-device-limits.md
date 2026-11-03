---
name: App request device limits
description: Privacy boundary for cross-browser build-request abuse prevention.
---

Use a first-party, coarse device signal only to enforce build-request cooldowns alongside IP and the signed browser cookie. Keep the raw signal out of storage and admin views; do not add third-party tracking or sensitive browser fingerprinting. Treat the signal as probabilistic, not as a guaranteed device identity.

**Why:** The user wants to make cooldown bypass through incognito, other browsers, or a changing router IP harder without displaying device identity in admin tools.

**How to apply:** Keep this information confined to abuse prevention. A matching signal can collide or be spoofed, so it should supplement—not replace—server-side limits.
