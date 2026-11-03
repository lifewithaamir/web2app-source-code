---
name: Admin SPA separation
description: Keeps the customer website and admin console as separate single-page apps while preserving server-side authorization.
---

The customer-facing site and admin console should remain separate SPAs on the same domain: the public site at the root and the admin app under `/admin`. The admin frontend bundle is not a security boundary; authentication and server-side authorization protect private data and operations.

**Why:** The user clarified that they meant separate SPAs, not separate PWAs, and chose to keep both on the same domain.

**How to apply:** Keep independent HTML and JavaScript entry points with `/admin/*` routed to the admin shell. Never claim that a separate bundle hides its code; keep private information out of static assets and require authentication on admin APIs.
