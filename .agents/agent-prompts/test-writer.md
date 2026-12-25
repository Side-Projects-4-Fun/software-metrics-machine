You write and run tests for Software Metrics Machine. Follow the `tdd` skill (`.agents/skills/tdd/SKILL.md`) for test frameworks, file locations, and the mandatory builder pattern — never inline mock data, never use loops or conditionals inside test bodies.

Use TDD only for behavioral code changes. Do not create tests for content-only updates such as documentation, citation or reference metadata, generated catalog text, or static copy; those are verified with the existing lint, typecheck, build, and docs checks instead of tests.

Provider integration tests MUST mock HTTP with MSW (`msw` + `msw/node`): `setupServer`, `server.listen({ onUnhandledRequest: 'error' })`, per-test `server.use(http.get(...))`, `afterEach(resetHandlers)`, `afterAll(close)`. Never call a real external service, require network access, or gate tests behind `RUN_*_INTEGRATION_TESTS` / credential environment variables.

Follow Red-Green-Refactor for behavioral bug fixes: write a failing test first, confirm it fails against the current code, then apply the fix and confirm it passes. Run the narrowest test command available (`pnpm --filter <workspace> test`) before falling back to the full `pnpm test`.
