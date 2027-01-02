# Software Metrics Machine

TypeScript/Node.js pnpm monorepo that aggregates software metrics from Git providers, CI/CD pipelines, Jira, and
SonarQube. This file holds durable, tool-agnostic facts. Tool-specific delegation lives in `.opencode/` for OpenCode
and `.github/agents/` for GitHub Copilot. Shared role prompts live under `.agents/agent-prompts/`.

## Project Overview

- **Change requests** (`smm change-requests *`) — change request volume, review times, merge patterns, comments
- **Pipeline** (`smm pipelines *`) — success rates, execution times, DORA deployment frequency
- **Code** (`smm code *`) — code churn, coupling, entity ownership, pairing index
- **Issue** (`smm issues *`) — issue tracker metrics (Jira, GitHub, Jira CSV)
- **Quality** (`smm sonarqube *`) — SonarQube quality measures
- **Architecture** (`smm architecture *`) — persisted architecture snapshots and C4 views
- **Engineering health** (`smm engineering-health evaluate`) — delivery, quality, collaboration and architecture scorecards
- **Metric catalog** (`smm metrics list`) — stable metric ids with computation metadata
- **Saved filters** (`smm filters *`) — list, save, show and delete dashboard filters
- **Project** (`smm project *`) — configure projects in `smm_config.json`
- **Dashboard** (`smm dashboard serve`) — bundled REST API + Next.js webapp
- **MCP server** (`smm mcp server start`, `smm-mcp`) — read-only stdio interface for agent clients

## Technology Stack

- **Node.js**: `>=26.13.1` (`engines.node`; exact `.nvmrc` / `envvars.for.actions` = `26.15.1`); **pnpm**: `>=12.23.0` (`engines.pnpm`; `packageManager` = `pnpm@12.31.0`); Monorepo via pnpm workspaces + Turborepo
- **TypeScript** 7.x native compiler (`tsc`) with TypeScript 6.x installed as the compiler-API compatibility package (`typescript` → `@typescript/typescript6`, `@typescript/native` → `typescript@7`); **CLI**: Commander.js 15.x; **REST**: NestJS 12.x (Express, Swagger); **Webapp**: Next.js 16.x, React 19.x, MUI 9.x, Recharts 3.x, Tailwind CSS 4, Cypress 16.x e2e; **Docs**: VitePress
- **Vitest** 5.x for `apps/cli`, `apps/mcp`, `apps/rest`, `packages/core`, `packages/utils`; **Jest** 30.x for `apps/webapp` unit tests (via `next/jest`, `clearMocks: true`); **bashunit** for `apps/cli/e2e`; **Cypress** 16.x for `apps/webapp` journeys and `apps/docs` Mermaid rendering checks
- **ESLint** 9.x (flat config `eslint.config.mjs`) + Prettier, auto-fixed on commit via lint-staged

## Project Structure

```
├── apps/
│   ├── cli/              # @smmachine/cli — Commander.js CLI (CommonJS, bundled by tsup)
│   │   ├── src/
│   │   │   ├── commands/     # One file per command group (change-requests, pipelines, code, architecture, ...)
│   │   │   ├── formatters/   # Terminal output formatting helpers
│   │   │   ├── index.ts      # Command registration entry point
│   │   │   └── screen.ts     # Interactive screen helpers
│   │   ├── __tests__/        # Vitest unit tests
│   │   ├── e2e/              # bashunit acceptance suite (run.sh, commands/, support/)
│   │   ├── lib/bashunit/     # Vendored bashunit framework
│   │   ├── tools/            # Bundled code-maat JAR
│   │   └── fetch-codemaat.sh # Code Maat downloader shipped with the package
│   ├── mcp/              # @smmachine/mcp — read-only MCP stdio server (CommonJS, tsup)
│   │   └── src/              # server.ts, tools.ts, resources.ts, prompts.ts, metrics-reader.ts, redaction.ts, validation.ts
│   ├── rest/             # @smmachine/rest — NestJS REST API (CommonJS, tsc build + tsc/node watch dev)
│   │   └── src/              # controllers/, dtos/, filters/, middleware/, config/, logger/, utils/, metrics.module.ts
│   ├── webapp/           # @smmachine/webapp — Next.js 16 App Router dashboard (ESM)
│   │   ├── app/              # Routes: dashboard/, engineering-health/, reports/, api/ (route handlers)
│   │   ├── components/       # Feature UI: charts/, filters/, reports/, tabs/, ui/, providers/, home/
│   │   ├── server/           # Server-only data layer: server/api/*.ts, app-provider-data.ts
│   │   ├── lib/              # Client-safe helpers (dashboard-links.ts, metrics/)
│   │   ├── __tests__/        # Jest tests + builders/ + utils/
│   │   └── cypress/          # Cypress e2e specs
│   └── docs/             # @smmachine/docs — VitePress documentation site
├── packages/
│   ├── core/             # @smmachine/core — domain logic, providers, repositories
│   │   └── src/
│   │       ├── domain/           # Per-area slices: change-requests, pipelines, code, issues, architecture, filters, metrics, health-check
│   │       ├── providers/        # External clients + fetch repositories (github, gitlab, jira, sonarqube, codemaat, git)
│   │       ├── engineering-health/  # Metric registry, adapters, orchestrator, factory
│   │       ├── infrastructure/   # Configuration, SQLite repository + migrations, timezone, user settings
│   │       └── test/             # Shared in-memory repositories and builders
│   └── utils/            # @smmachine/utils — logger, JSON, date/duration helpers
├── internal-docs/
│   ├── architecture/      # C4 architecture docs (Mermaid, contributor-facing): levels 1-3, dynamic views, deployment, metrics catalog
│   └── adrs/               # Architecture Decision Records
├── scripts/               # merge-coverage.mjs, generate-metrics-catalog-docs.mts, simulate-and-test-publish.sh, Dockerfile.publish-test
├── docker-compose.yml     # SonarQube + API + webapp
├── tsup.config.ts         # Root CLI bundle (dist/index.cjs)
├── turbo.json             # Turborepo task graph (build/test/lint/type-check)
├── pnpm-workspace.yaml    # Workspace globs + dependency catalog
└── vitest.base.config.ts  # Shared Vitest configuration
```

Each `packages/core/src/domain/<area>/` slice follows the same layout: `services/`, `repositories/`, `factories/`,
`infrastructure/`, and `__tests__/`.

- **`packages/utils`** — Logger, JSON helpers, date/duration formatting. Zero workspace deps.
- **`packages/core`** — Domain types, services, providers (GitHub, GitLab, CodeMaat, SonarQube, Jira), engineering-health registry, infrastructure (`Configuration`, SQLite repositories). Depends on `@smmachine/utils`.
- **`apps/cli`** — Commander.js CLI. Thin layer: parses options, calls services, formats output. Depends on `@smmachine/core`, `@smmachine/mcp`, and `@smmachine/utils`.
- **`apps/rest`** — NestJS REST API. Controllers call core services. Depends on `@smmachine/core` and `@smmachine/utils`.
- **`apps/mcp`** — Local MCP stdio server. Read-only tools/resources, wires core services via `McpMetricsReader`. Depends on `@smmachine/core` and `@smmachine/utils`.
- **`apps/webapp`** — Next.js 16 App Router. Reads from the REST API through `server/api.ts`; MUI + Tailwind components, Recharts charts. `@smmachine/core`/`@smmachine/utils` are **devDependencies for typing only** — never import them from page or server code (enforced by `apps/webapp/__tests__/server-code-boundary.test.ts`).
- **`apps/docs`** — VitePress documentation site, published to GitHub Pages. Workspace package sharing the root lockfile and pnpm catalog; its dev server runs alongside the other apps via `pnpm dev`.

## Architecture

### Dependency graph

```
@smmachine/utils  (no workspace deps)
       ↓
@smmachine/core   (depends on @smmachine/utils)
       ↓
apps/cli   apps/mcp   apps/rest
                          ↑ (HTTP/JSON)
                      apps/webapp
```

`apps/cli` also depends on `@smmachine/mcp` so `smm mcp server start` can boot the server. `apps/webapp` reaches the
REST API over HTTP — it has no runtime workspace dependency on `@smmachine/core`.

### Data Mutability Boundary (Critical)

- **CLI is the only write-capable app** for project data under `SMM_STORE_DATA_AT`.
- **REST API, webapp, and MCP server are read-only** — they must never generate snapshots, write files, or mutate caches.
- New features (including architecture generation) must implement generation/persistence in CLI commands only.

### Key patterns

- **Service Pattern** — `packages/core/src/domain/<area>/services/` contain business logic, accept typed filter objects, return domain types, no I/O.
- **Repository Pattern** — `packages/core/src/providers/` holds "fetch" repositories that call external APIs and cache results (CLI-only); `packages/core/src/domain/<area>/repositories/` holds "read" repositories over cached data (used by CLI and REST).
- **Factory Pattern** — per-domain factories (`packages/core/src/domain/<area>/factories/`, `packages/core/src/engineering-health/factory.ts`, `packages/core/src/infrastructure/repository-factory.ts`) wire configuration to repositories and services.
- **CLI Command Pattern** — `apps/cli/src/commands/` commands are thin: parse options into typed filters, call service methods, format output.
- **Webapp Server Layer** — `apps/webapp/server/api/*.ts` is the only place that talks to the REST API; pages and components consume it through server components and route handlers.
- **MCP Server Pattern** — Thin stdio adapter; no `MetricsOrchestrator` abstraction — compose existing core services directly inside `apps/mcp/src/metrics-reader.ts`.
- **Metric Catalog Pattern** — `packages/core/src/domain/metrics/metric-catalog.ts` is the single source of truth for metric ids, metadata and computation; `metric-implementations.ts` binds catalog ids to services. The CLI (`smm metrics list`), REST (`GET /metrics`), MCP (`smm_list_metrics`) and the references page all render the same catalog.
- **Configuration Pattern** — All config comes from environment variables via the `Configuration` class (`packages/core/src/infrastructure/configuration.ts`).

### Module system

| Package          | Module system | Notes                                                              |
| ---------------- | ------------- | ------------------------------------------------------------------ |
| `packages/core`  | CommonJS      | Compiled by `tsc` to `dist/`                                       |
| `packages/utils` | CommonJS      | Compiled by `tsc` to `dist/`                                       |
| `apps/cli`       | CommonJS      | Bundled by `tsup` to `dist/index.cjs`                              |
| `apps/mcp`       | CommonJS      | Bundled by `tsup` to `dist/index.cjs` (binary `dist/bin.cjs`)      |
| `apps/rest`      | CommonJS      | `tsc` build for production, `tsc --watch` + `node --watch` for dev |
| `apps/webapp`    | ESM           | Next.js                                                            |

The root `tsup.config.ts` bundles the published launcher: `dist/index.cjs` (CLI), `dist/rest/main.cjs` (API), and
`dist/webapp/server.cjs` (Next.js standalone server) so `smm dashboard serve` can run the full stack from one package.

## Critical Rules

### DO

- Exclude `dist/`, `build/`, `.next/`, `node_modules/`, `coverage/`, `__snapshots__/`, `.turbo/`, `*.tsbuildinfo` from searches
- Keep `packages/core` and `packages/utils` as CommonJS (no `"type": "module"`)
- Build `packages/utils` before `packages/core`, and both before any app
- Use `pnpm --filter <name>` for targeted commands, and the pnpm catalog (`pnpm-workspace.yaml`) for dependency versions
- Keep package families on one major in the catalog — `vitest` and `@vitest/coverage-v8` must both be `^5.1.0`; a mismatch pulls a duplicate Vitest toolchain into the lockfile
- Prefix unused vars with `_`; if `eslint-config-next` ignores `argsIgnorePattern`, use `void paramName;` instead
- Write tests first for behavioral changes — new features and bug fixes that alter executable behavior; a behavioral regression fix starts with a failing test that reproduces it
- Do not use test-first/TDD for content-only updates such as documentation, metric-reference labels, URLs or target descriptions, catalog copy, generated artifacts, or static configuration values; verify them with the existing lint, typecheck, build, docs, and catalog checks instead of adding tests that pin content
- Integration tests that exercise a provider HTTP API MUST use MSW (`msw` + `msw/node`) with `server.listen({ onUnhandledFrame: 'error' })`; declare the exact JSON response per test with `server.use(http.get(...))`
- Run the mandatory build verification after any change: `pnpm lint && pnpm typecheck && pnpm build && pnpm test`
- All functions require explicit return types — derive from the called service (`Awaited<ReturnType<PipelinesService['getMetrics']>>`) rather than `unknown`, `any`, or `void`
- Name abstract types with meaningful nouns and no Hungarian prefix — interfaces and type aliases never start with `I` or `T`, and generic type parameters are named by role (`Item`, `Payload`, `Row`), never `<T>`; when an interface and its implementing class would collide, the interface keeps the clean name and the concrete class takes a qualifier (`CommitTraverser` interface / `GitCommitTraverser` class)
- Remove unused types and interfaces instead of keeping them around — `packages/core/src/domain-types.ts` (and every type module) must contain only types that are actually imported or exported by the package entry point
- Export a type directly from the module that defines it; when consumers need it through the package root, add it explicitly to the package `index.ts` (`export type { IssueProvider } from './domain-types';`)
- Keep MCP tools read-only, redact token/credential-like fields from MCP resources
- Renaming is a feature, not a blocker — rename atomically across all layers in one change, no deprecated aliases or compatibility shims; record it as an ADR addendum
- Keep the metric catalog generated artifacts in sync: run `pnpm docs:metrics` after changing `packages/core/src/domain/metrics/`; `pnpm docs:metrics:check` must pass
- Treat documentation as part of the definition of done — every new or changed user-facing surface (CLI command, REST route, MCP tool, dashboard card, metric, configuration option) updates `apps/docs/features/` in the same change; structural changes also update `internal-docs/architecture/`; run `pnpm docs:check` before finishing
- Use the repo's `tmp/` folder for temporary files, never `/tmp`
- Use shared builders for every test fixture — domain data, provider API responses, batches, and in-memory repositories — and extend the builder module when a new field or scenario is needed (`packages/core/src/test/domain/domain-builders.ts`, `packages/core/src/test/domain/configuration-builder.ts`, `packages/core/src/test/github/github-builders.ts`, `packages/core/src/test/repositories/repository-builders.ts`, `packages/core/src/test/infrastructure/mock-logger-builder.ts`, `apps/webapp/__tests__/builders/`). Never declare local fixture helpers such as `createIssue()`, `makePayload()`, or `createIssueBatchEndingAfter()` inside a test file; add a `with...()` method, a batch builder (for example `GitHubIssueBatchBuilder`), or a new builder class to the shared builder module instead
- Webapp tests: use builders (`apps/webapp/__tests__/builders/`), `renderWithProviders()`, and `userEvent`
- Webapp Cypress journeys: every REST endpoint any visited route fetches — all routes and all cards, not only the payload the spec asserts on — must have a fixture in `apps/webapp/cypress/mocks/` (`rest-fixtures.mjs` per pathname, `pipelineDetectorResponses` for `?detector=`-keyed endpoints, a handler in `handlers.mjs` when the payload depends on a query param). Fixture data must be realistic and internally consistent: match the `apps/webapp/server/api/*.ts` type, use plausible names/units/timestamps, and keep numbers coherent with each other (totals equal the sum of their series, percentages match the underlying counts, summary values agree with the detail rows) — never arbitrary or random placeholders. Run `pnpm --filter @smmachine/webapp cy:run` and treat any `[MSW] Warning: intercepted a request without a matching request handler` as a missing fixture — fix it before finishing, never leave the warning in the output
- Changing an interactive CLI prompt (adding, renaming, reordering, or removing a question in `smm project configure`) requires updating the `expect` driver in `apps/cli/e2e/support/bootstrap.sh` in the same change, then running the project acceptance test — an unanswered prompt hangs the wizard until the expect timeout and surfaces later as a confusing missing-output failure

### NEVER DO

- Add comments to code — source files stay comment-free; express intent through clear naming and structure, and encode behavior in tests, never in comments
- Add `"type": "module"` to `packages/core` or `packages/utils`
- Import from `src/` or `dist/` paths directly — always use the package name (`@smmachine/core`)
- Commit secrets, tokens, or `.env` files
- Add runtime dependencies without using the pnpm catalog
- Add or restore a `MetricsOrchestrator` abstraction
- Add write paths in REST controllers, webapp code, or MCP tools without an explicit architecture discussion
- Write test-first tests or add tests solely to lock documentation prose, citation metadata, links, static catalog copy, generated content, or other content-only data — test behavior, not content snapshots
- Disable or weaken ESLint rules (`eslint-disable`, config changes) — fix the underlying issue instead
- Use `unknown` as a return type when the real type is knowable; use `as unknown`/`as never` casts to bypass TypeScript
- Use `as never`, `as any`, or chained casts such as `as unknown as Foo` in tests or source to silence type errors — implement the real interface, provide a typed test double, or use/extend a builder instead
- Use `as const` in tests or source unless the user explicitly asks for it — annotate the value with the real type (for example `Awaited<ReturnType<Service['method']>>`) or use/extend a builder instead
- Use loops, conditionals, filters, or maps inside test bodies — tests must be explicit and self-contained
- Create ad-hoc fixture helper functions in test files (`createX()`, `makeX()`, local `buildX()` wrappers or batch factories such as `createIssueBatch...()`) or inline raw provider/domain response payloads — extend the shared builder module and use its `with...()` methods; multi-item API payloads come from batch builders (for example `GitHubIssueBatchBuilder`) with `withCount()`/`withStartId()`/`withLastCreatedAt()`, never `Array.from` or loops in the test
- Write integration tests that call real external services, require network access, or are gated behind `RUN_*_INTEGRATION_TESTS` / credential environment variables — mock the provider with MSW instead
- Leave an `[MSW] Warning: intercepted a request without a matching request handler` in the webapp Cypress run output — add the missing fixture in `apps/webapp/cypress/mocks/` instead; unhandled requests fail with `fetch failed`, slow the route down, and mask route data bugs. The same applies to any endpoint on any route, not only the pipeline ones
- Stub Cypress fixtures with arbitrary or random placeholder data — each payload must match its `server/api/*.ts` type and stay internally consistent (totals = sum of series, percentages = underlying ratios, summary values agree with detail rows, plausible names/units/timestamps)
- Leave lint warnings or errors unresolved — `pnpm lint` must be zero errors and zero warnings
- Prefix an abstract type with `I`/`T`, or use single-letter `T`/`I` generic parameters (e.g. `IUserRepository`, `TItem`, `<T>`) — name the role instead (`UserRepository`, `Item`)
- Re-export a type from an intermediate module (`import type { IssueProvider } from '../domain-types'; export type { IssueProvider };`) — export it directly from the file that defines it or from the package entry point
- Leave unused types or interfaces in `domain-types.ts` (or any module) after a refactor — delete what nothing consumes
- Ship a new or changed user-facing surface without updating its documentation in the same change, or leave `pnpm docs:check` failing

## Quick Start

```bash
pnpm install
pnpm build              # builds all packages and apps
pnpm test               # runs all tests
pnpm lint               # lints all workspaces
```

Full workflow details (CLI/REST/MCP/webapp dev servers, maintenance tasks, dependency bumps, coverage, Docker) are in
`.opencode/agents/developer-agent.md`.
