<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Cypress e2e MSW fixtures

The webapp Cypress journeys run MSW in the Next.js Node process (`cypress/mocks/`), so every REST endpoint a visited
route fetches must be stubbed there.

- `cypress/mocks/rest-fixtures.mjs` — add the payload keyed by endpoint pathname; `handlers.mjs` picks it up
  automatically.
- Endpoints whose response depends on a query parameter (for example `GET /pipelines/detect?detector=…`) go in
  `pipelineDetectorResponses` and get an explicit handler in `handlers.mjs`.
- Add fixtures for **every** endpoint a route loads — on every route, including secondary cards, lookups and
  detector calls, not just the payload the spec asserts on. Match the type in `apps/webapp/server/api/*.ts`.
- Fixtures must be realistic and internally consistent: plausible names, units and timestamps; totals equal the
  sum of their series; percentages match the underlying counts; summary values agree with the detail rows. Never
  fill a payload with arbitrary or random placeholder numbers.
- Run `pnpm --filter @smmachine/webapp cy:run` and treat any `[MSW] Warning: intercepted a request without a matching
  request handler` in the output as a missing fixture — fix it before finishing. Unhandled requests resolve to
  `fetch failed`, stall the route for seconds, and hide broken data paths.

See `cypress/README.md` for the runner, browser, and page-object conventions.
