---
name: Admin authentication
description: WebToApp Cloud admin sign-in, authenticator setup, recovery codes, and session expiry.
---

Admin sign-in uses one private access ID of any non-empty length stored as a Replit Secret. Keep the first authenticator enrollment behind the existing CAPTCHA. After enrollment, require a six-digit TOTP code or a one-time recovery code; show CAPTCHA again after repeated sign-in failures. Do not add username or password input fields.

Authenticator secrets are encrypted using a key derived from `SESSION_SECRET`. Keep that secret stable and identical on every app host; changing it makes existing authenticator secrets unreadable and requires re-enrollment. Recovery codes are one-time and shown only when generated, so admins must save them securely.

When a protected admin session expires, redirect directly to the public homepage. Keep `/admin` on its branded 404 page.

**Why:** admin access must remain a single-ID flow while adding authenticator-based second-factor protection and a usable offline recovery path.

**How to apply:** accept any non-empty private access ID, never expose it in logs or public config, retain rate limiting, require CAPTCHA before TOTP enrollment and after repeated failures, preserve authenticator/recovery-code checks, keep `SESSION_SECRET` stable across hosts, and send expired sessions to the homepage.

**Why:** the user chose a direct homepage redirect after an admin session expires instead of showing an error page or returning to sign-in.
