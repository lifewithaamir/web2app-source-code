---
name: Admin access ID
description: The required single-credential-field sign-in design for WebToApp Cloud administration.
---

Admin sign-in uses one private access ID of any non-empty length stored as a Replit Secret, plus a separate four-digit CAPTCHA. The user explicitly wants short IDs such as four digits accepted. Do not add username or password input fields back to this login page.

**Why:** the user explicitly requested that the Login ID have no minimum or maximum length and that four-digit IDs be accepted.

**How to apply:** future changes to `/admin/login` must keep the private access ID as the sole credential field, accept any non-empty length, retain CAPTCHA/rate limiting, and never display the access ID in logs or public config.
