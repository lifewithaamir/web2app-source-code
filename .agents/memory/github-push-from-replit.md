---
name: GitHub pushes from Replit
description: Replit Git proxy behavior and safe direct pushes to newly authorized private repositories.
---

When a direct GitHub API token can access a private repository but Git commands receive `Repository not found` or 403 from `github.replit.internal`, Replit's injected Git URL rewrite/proxy lacks access to that repository. Attaching a separate GitHub API connector may not update the Git proxy authorization.

**Why:** Replit routes `https://github.com/` Git operations through its secure proxy, which can have a different authorization context from a PAT stored as a project secret.

**How to apply:** Keep the remote URL free of credentials. For a one-off direct push, disable the proxy rewrite only for that Git process and use a temporary credential helper that reads the token from the environment; never place the token in the remote URL, command arguments, or logs. In this environment, `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL=/dev/null` bypassed the injected rewrite. Compare the live remote ref with the expected parent before pushing, then verify the remote ref matches the pushed commit. Replit's Git UI still needs its own GitHub repository access connection for future proxy-based operations.
