---
name: WhatsApp message context
description: Keep homepage inquiries PIN-free while inserting real PINs into build/status support messages.
---

Homepage visitors may contact WebToApp Cloud just to ask general questions, so homepage WhatsApp links must not require or show an app PIN. Use a general inquiry message there, even as a safe fallback when only a build-specific contact exists. For messages opened from a submitted build or its status page, replace `{PIN}` and `[Enter PIN]` with the request's actual six-digit PIN.

**Why:** The user noted that homepage visitors may only be seeking information and may not have submitted a build or received a PIN.

**How to apply:** Keep homepage inquiry templates separate from status/build support templates. Any contact-template changes should preserve context-aware PIN insertion and avoid placeholder text on public homepage links.
