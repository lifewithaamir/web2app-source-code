---
name: CAPTCHA scope
description: Project rule for which public actions require CAPTCHA verification.
---

Require CAPTCHA when a customer submits the final app-build request. Do not require CAPTCHA when requesting an upload URL or uploading the optional app logo. Preserve separate abuse controls on uploads, including per-IP rate limits, MIME validation, the 5 MB limit, and expiring upload tickets. CAPTCHA remains appropriate for admin authentication and other protected actions that already require it.

**Why:** The user explicitly clarified that CAPTCHA is meant to prevent automated app submissions, not block logo uploads; upload-side CAPTCHA enforcement previously prevented the request flow from working.

**How to apply:** Keep CAPTCHA fields and verification on the final app request. Do not add CAPTCHA requirements to the logo upload API contract, server route, or client mutation.
