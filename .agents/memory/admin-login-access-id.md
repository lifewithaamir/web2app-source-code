---
name: Admin access ID
description: The required single-credential-field sign-in design for WebToApp Cloud administration.
---

Admin sign-in uses one private access ID of any non-empty length stored as a Replit Secret, plus a separate four-digit CAPTCHA. The user explicitly wants short IDs such as four digits accepted. Do not add username or password input fields back to this login page.

When a protected admin session expires, redirect directly to the public homepage. Keep `/admin` on its branded 404 page.

**Why:** the user explicitly requested that the Login ID have no minimum or maximum length and that four-digit IDs be accepted.

**How to apply:** future changes to admin authentication must keep the private access ID as the sole credential field, accept any non-empty length, retain CAPTCHA/rate limiting, never display the access ID in logs or public config, and send expired sessions to the homepage.

**Why:** the user chose a direct homepage redirect after an admin session expires instead of showing an error page or returning to sign-in.
