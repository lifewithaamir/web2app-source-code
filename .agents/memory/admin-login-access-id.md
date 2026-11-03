---
name: Admin authentication
description: WebToApp Cloud admin sign-in, authenticator setup, recovery codes, and session expiry.
---

Admin sign-in uses one private access ID of any non-empty length stored as a Replit Secret. Keep the first authenticator enrollment behind the existing CAPTCHA. After enrollment, require a six-digit TOTP code or a one-time recovery code; show CAPTCHA again after repeated sign-in failures. Do not add username or password input fields.

Authenticator secrets are encrypted using a key derived from `SESSION_SECRET`. Keep that secret stable and identical on every app host; changing it makes existing authenticator secrets unreadable and requires re-enrollment. Recovery codes are one-time and shown only when generated, so admins must save them securely.

When a protected admin session expires, redirect directly to the public homepage. Keep `/admin` on its branded 404 page.

On explicit logout, clear cached admin query data before navigating to the sign-in route. If a protected admin API returns 401, clear that cache and send the browser to the public homepage instead of leaving stale admin content on screen.

**Why:** admin access must remain a single-ID flow with a usable offline recovery path, expired sessions should go to the public homepage, and stale authenticated queries must not reopen protected pages after logout.

**How to apply:** accept any non-empty private access ID, never expose it in logs or public config, retain rate limiting, require CAPTCHA before TOTP enrollment and after repeated failures, preserve authenticator/recovery-code checks, keep `SESSION_SECRET` stable across hosts, and send expired sessions to the public homepage. Clear cached admin data before every logout or expiry redirect so cached authenticated state cannot route back into a protected page.
