---
name: test-writer
description: Writes and runs Vitest/Jest tests for behavioral code changes in Software Metrics Machine following the builder-pattern and TDD conventions; not for documentation or content-only metadata updates
mode: subagent
permission:
  bash:
    "*": ask
    "pnpm test*": allow
    "pnpm --filter*": allow
    "pnpm run test*": allow
    "pnpm vitest*": allow
---

Follow the shared role instructions in `.agents/agent-prompts/test-writer.md`.
