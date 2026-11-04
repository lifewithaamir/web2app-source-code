---
name: Play Store build cancellation
description: Safety rules for stopping and recovering Google Play package workflows.
---

Admin cancellation must target a stored GitHub run ID or a unique per-attempt ID. For older attempts with no exact identity, never cancel an active run; recover a terminal failed run only when a narrow time match is unique. If the match is ambiguous or GitHub cannot verify it, leave the request and files unchanged. A cancelled attempt restores the last ready ZIP and keeps the permanent signing-key vault and monotonic version counter.

**Why:** a stale “building” state must not lead to cancelling another customer’s workflow or losing the last usable package or signing key.

**How to apply:** use these rules in any future Play Store cancellation, timeout, or stale-status recovery path.
