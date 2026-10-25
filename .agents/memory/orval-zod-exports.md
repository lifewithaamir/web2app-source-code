---
name: Orval Zod exports
description: Avoid duplicate TypeScript exports in generated Zod API schemas.
---

When Orval generates operation types with path or query parameters, the generated `api` and `types` modules can expose overlapping names. A barrel that star-exports both can fail TypeScript with duplicate-export errors.

**Why:** repeated schema code generation restored the conflicting barrel export and blocked workspace type checks.

**How to apply:** after running API code generation, keep the Zod package barrel exporting the canonical generated API module only; do not edit the generated schema files to work around the duplicate.
