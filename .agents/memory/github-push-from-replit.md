---
name: GitHub pushes from Replit
description: Replit Git proxy behavior and safe direct pushes to newly authorized private repositories.
---

When a Git command receives `Repository not found` or 403 from `github.replit.internal`, first verify the configured remote's owner and repository against the connected GitHub account; a mismatched repository name can look like an authorization failure. In this workspace, the canonical repository is `lifewithaamir/web2app-source-code`. If the target is correct but the proxy still rejects access, a separate GitHub API connector may not update Git proxy authorization.

**Why:** Replit routes `https://github.com/` Git operations through its secure proxy, and this workspace's inherited remote initially named a different repository even though the GitHub App connection could access the canonical one.

**How to apply:** Keep remote URLs free of credentials. Confirm `git remote -v` names the expected owner/repository before pushing; after correcting it, fetch and confirm the tracking branch, then verify the remote ref matches the pushed commit. Only if the canonical target still fails, diagnose proxy authorization separately. Replit's Git UI still needs its own GitHub repository access connection for future proxy-based operations.
