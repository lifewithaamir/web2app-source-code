---
name: GitHub Actions callback secrets
description: Safely handle per-request data and callback URLs in Android build workflows.
---

Never put per-request callback URLs, signed upload URLs, or customer build configuration in job- or step-level `env:` blocks if they may appear in Actions logs. Read the values from `$GITHUB_EVENT_PATH` inside the step, mask each URL immediately, and keep customer app names and website addresses out of routine build output. A workflow must also have its callback helper available before use, and its failure callback must still work if source checkout itself fails.

GitHub Actions cannot read Replit workspace Secrets. Credentials needed by an Actions workflow must be stored in GitHub Actions repository or environment secrets; do not request them through Replit Secrets for that workflow.

**Why:** GitHub Actions logs printed step environment values before a masking step ran, and an APK workflow called its local callback script before checkout made that file available.

**How to apply:** For every `repository_dispatch` build workflow, avoid logging payload values, mask temporary URLs before network requests, check out source before invoking tracked scripts, and preserve a self-contained failure-reporting fallback for checkout errors.

**How to apply:** When an external credential is consumed by a GitHub Actions job, configure it in that repository's Actions secrets and verify the workflow never prints it.
