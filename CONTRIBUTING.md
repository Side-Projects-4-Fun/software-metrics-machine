# Contributing to Software Metrics Machine

Thanks for contributing. This repository is a **pnpm TypeScript monorepo** with applications in `apps/*` and shared libraries in `packages/*`.

## Table of Contents

- [Requirements](#requirements)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Development Workflows](#development-workflows)
- [Codebase Architecture](#codebase-architecture)
- [Testing](#testing)
- [Linting and Formatting](#linting-and-formatting)
- [Docker](#docker)
- [Pull Request Process](#pull-request-process)
- [Contribution Guidelines](#contribution-guidelines)
- [Troubleshooting](#troubleshooting)
  - [SQLite data queries](#sqlite-data-queries)
- [License](#license)

## Requirements

| Tool    | Version    | Notes                                          |
| ------- | ---------- | ---------------------------------------------- |
| Node.js | `>=26.13.1` | Exact: `26.15.1` — see `.nvmrc`, use `nvm use` |
| pnpm    | `>=12.23.0` | Exact: `12.31.0` (`packageManager`)            |
| Git     | any        |                                                |

### TypeScript toolchain

The workspace runs **TypeScript 7** (`tsc`, the native compiler) for builds and type-checking, with
**TypeScript 6** installed alongside as the compiler-API compatibility package. TypeScript 7 does not ship a
programmatic API yet, so tooling that needs one keeps resolving `typescript` to 6.x. Today that is exactly two
consumers: ESLint's `@typescript-eslint/parser` (type-aware linting) and `tsup`'s DTS build (`dts: true` in
`apps/cli` and `apps/mcp`). Everything else runs on TS 7 natively: Next.js type-checks by shelling out to the
`tsc` binary when the API is missing, `dependency-cruiser` does not depend on `typescript` at all, and
`@nestjs/swagger` only peers on it for its (unused) CLI plugin.

Both packages come from the pnpm catalog in `pnpm-workspace.yaml`:

| Package              | Alias                         | Binary |
| -------------------- | ----------------------------- | ------ |
| `typescript`         | `npm:@typescript/typescript6` | `tsc6` |
| `@typescript/native` | `npm:typescript@^7`           | `tsc`  |

Never point `typescript` straight at 7.x — the API consumers above will break. See `AGENTS.md` for the full
technology stack.

Optional:

- **Docker / Docker Compose** — for local SonarQube analysis or running the full stack in containers
- **Java** — only for Code Maat source-code analysis (the JAR is bundled in `apps/cli/tools/`)

### Quick environment check

```bash
node --version   # should be >=26.13.1
pnpm --version   # should be >=12.23.0
nvm use          # if using nvm, reads .nvmrc
```

## Project Structure

```
├── apps/
│   ├── cli/              # Commander.js CLI (@smmachine/cli)
│   │   ├── src/          # index.ts, commands/, factories/, formatters/, screen.ts
│   │   ├── __tests__/    # Vitest unit tests
│   │   ├── e2e/          # bashunit acceptance suite
│   │   ├── lib/bashunit/ # Vendored bashunit runner
│   │   └── tools/        # Bundled code-maat JAR
│   ├── mcp/              # Read-only MCP stdio server (@smmachine/mcp)
│   ├── rest/             # REST API (@smmachine/rest, NestJS)
│   │   └── src/          # controllers/, dtos/, filters/, middleware/, config/, logger/, utils/
│   ├── webapp/           # Next.js dashboard (@smmachine/webapp)
│   │   ├── app/          # App Router routes (dashboard/, engineering-health/, reports/, api/)
│   │   ├── components/   # Feature UI (charts/, filters/, reports/, tabs/, ui/, providers/)
│   │   ├── server/       # Server-only data layer (server/api/*.ts)
│   │   ├── lib/          # Client-safe helpers
│   │   ├── __tests__/    # Jest tests + builders/ + utils/
│   │   └── cypress/      # Cypress e2e specs
│   └── docs/             # VitePress documentation site (@smmachine/docs)
├── packages/
│   ├── core/             # Domain logic, providers, repositories (@smmachine/core)
│   │   └── src/          # domain/, providers/, engineering-health/, infrastructure/, test/
│   └── utils/            # Shared utilities — logging, JSON, date helpers (@smmachine/utils)
├── internal-docs/
│   ├── adrs/             # Architecture Decision Records
│   └── architecture/     # Architecture documentation (C4 diagrams in Mermaid)
├── scripts/              # merge-coverage.mjs, simulate-and-test-publish.sh
├── docker-compose.yml    # SonarQube + API + webapp containers
├── tsup.config.ts        # CLI bundler config
├── turbo.json            # Turborepo task runner config
├── pnpm-workspace.yaml   # Workspace definitions and dependency catalog
└── vitest.base.config.ts # Shared Vitest configuration
```

Each `packages/core/src/domain/<area>/` slice keeps the same layout: `services/`, `repositories/`, `factories/`,
`infrastructure/`, and `__tests__/`.

### Package responsibilities

- **`packages/utils`** — Logger, date formatting, JSON utilities. Zero dependencies on other workspace packages.
- **`packages/core`** — Domain types and per-area slices (change requests, pipelines, code, issues, architecture, filters, metrics), providers (GitHub, GitLab, Jira, SonarQube, CodeMaat, git), engineering-health registry, infrastructure (configuration, SQLite repositories, migrations, timezone). Depends on `@smmachine/utils`.
- **`apps/cli`** — Commander.js CLI. Depends on `@smmachine/core`, `@smmachine/mcp`, and `@smmachine/utils`.
- **`apps/rest`** — NestJS REST API. Depends on `@smmachine/core` and `@smmachine/utils`.
- **`apps/mcp`** — Read-only MCP stdio server exposing tools, resources, and prompts. Depends on `@smmachine/core`.
- **`apps/webapp`** — Next.js 16 dashboard with MUI 9 and Tailwind. Reads from the REST API through `server/api/*.ts`. `@smmachine/core`/`@smmachine/utils` are devDependencies for typing only — never import them from page code.
- **`apps/docs`** — VitePress documentation site served at `/software-metrics-machine/`. Has no runtime workspace dependencies; its dev server runs alongside the API and webapp via `pnpm dev`.

### Data mutability boundary (critical)

SMM enforces a strict write boundary across applications:

- **CLI is the only write-capable application** for project data and generated artifacts in `SMM_STORE_DATA_AT`.
- **REST API is read-only** and must only serve previously generated/persisted data.
- **Webapp is read-only** and must only consume REST responses.
- **MCP server is read-only** and exposes tools/resources over stdio without writing files or caches.

When implementing features (for example architecture generation), generation and persistence must happen in CLI commands. REST, webapp, and MCP must not create files, trigger generation jobs, or mutate caches as side effects.

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/Side-Projects-4-Fun/software-metrics-machine
cd software-metrics-machine
pnpm install
```

pnpm installs all workspace packages and links cross-dependencies automatically.

### 2. Build packages (required before running anything)

```bash
# Build all workspace packages and apps
pnpm build
```

> **Important:** `packages/core` and `packages/utils` must be built before any app can use them. The root `turbo.json` handles this automatically via `dependsOn: ["^build"]`.

### 3. Verify it works

```bash
# Run all tests
pnpm test

# Run the CLI (after build)
node dist/index.cjs --help
```

## Configuration

### Environment variables

Configuration is stored in `smm_config.json` inside the resolved data directory. The data directory comes from
`SMM_STORE_DATA_AT`, or from the `store_data_at` value saved in the user settings file
(`$XDG_CONFIG_HOME/smm/config.json`, falling back to `~/.config/smm/config.json`) when the env var is unset. Loading is
handled by the `Configuration` class in `packages/core/src/infrastructure/configuration.ts` together with the resolution
in `user-settings.ts`. Run `smm project configure` once to save a default data directory.

Most configuration lives in `smm_config.json`; see `apps/docs/features/configuration.md` for the full schema and the
project-specific `<REPO>_` environment variable overrides. The only global environment variable for configuration loading
is `SMM_STORE_DATA_AT`. Generic variables such as `GITHUB_TOKEN`, `JIRA_TOKEN`, `SMM_TIMEZONE`, or
`GIT_REPOSITORY_PATH` are not used.

| Variable            | Required | Description                                                                               |
| ------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `SMM_STORE_DATA_AT` | No       | Path to the data directory (optional when a default is saved via `smm project configure`) |
| `SMM_DEV_MODE`      | No       | Set to `true` during CLI dev to use local scripts                                         |

### Webapp environment

```bash
# apps/webapp/.env.local
SMM_REST_BASE_URL=http://localhost:8000
```

### Storage

Project data is persisted in a single SQLite database (`smm.sqlite`) per `SMM_STORE_DATA_AT` directory. SQLite is the
only storage backend — there is no configurable alternative. `RepositoryFactory.create()` always returns a
`SqliteRepository`, and every repository under `packages/core/src` is SQLite-backed.

Provider payloads are addressed by repository **namespaces** such as `prs.json` or `issues.json`. Those strings are keys
inside `smm.sqlite`, not files on disk; changing them would orphan existing cached data.

For test-only configuration objects, use `TestConfigurationBuilder`:

```typescript
const config = new TestConfigurationBuilder()
  .withGetPathFromGitProvider('/tmp')
  .build();
```

## Development Workflows

### CLI development

```bash
# Fast dev mode with tsx (no build step)
pnpm cli -- --help
pnpm cli -- change-requests summary

# Pass additional options
pnpm cli -- change-requests summary --start-date=2025-01-01 --output=json
```

The `pnpm cli` command runs `tsx src/index.ts` from `apps/cli` with `SMM_DEV_MODE=true`.

### REST API development

```bash
# Start the API on port 8000
pnpm --filter @smmachine/rest dev
```

This compiles with `tsc` (TypeScript 7 watch mode) and runs `dist/main.js` under `node --watch`, restarting on
source changes. The API serves Swagger docs at `http://localhost:8000/api/docs`.

### Webapp development

```bash
# Start the Next.js dashboard on port 3000
pnpm --filter @smmachine/webapp dev
```

Requires the REST API to be running. The webapp reads `SMM_REST_BASE_URL` from `apps/webapp/.env.local`.

### MCP server development

```bash
# Run the stdio server directly
SMM_STORE_DATA_AT=/path/to/smm-data pnpm --filter @smmachine/mcp dev

# Or via the CLI
SMM_STORE_DATA_AT=/path/to/smm-data pnpm cli -- mcp server start
```

### Running the full stack

```bash
# Starts the REST API (8000), webapp (3000), and VitePress docs (5173) concurrently
pnpm dev
```

### Dashboard (bundled)

```bash
# Start both bundled REST and webapp servers from the CLI
pnpm cli -- dashboard serve
```

### SQLite diagnostics

```bash
# Report row counts, payload size, and namespaces for the active project database
pnpm cli tools sqlite-stats

# Report a specific data folder, project directory, or database file
pnpm cli tools sqlite-stats --path /path/to/data-folder
pnpm cli tools sqlite-stats --path /path/to/data-folder/github_owner_repo/smm.sqlite

# Machine-readable output
pnpm cli tools sqlite-stats --path /path/to/data-folder --output json
```

Namespace load diagnostics are opt-in through `SMM_SQLITE_DEBUG` (`true` or `1`); nothing is shown when it is unset or
false. When enabled, every load prints a status line with the namespace, row count, payload size, duration, and memory
snapshot (heap used before/after, heap delta, heap total, and process RSS); loads over 256 MB of payload are flagged as
warnings.

### Acceptance and e2e suites

```bash
# bashunit CLI acceptance suite (apps/cli/e2e)
pnpm run test:cli:acceptance

# Cypress webapp e2e (boots the app with MSW-backed REST responses)
pnpm --filter @smmachine/webapp cy:run

# Cypress VitePress rendering e2e (boots vitepress dev, checks Mermaid SVG output)
pnpm --filter @smmachine/docs cy:run
```

The Cypress journeys run in CI as the `Browser Cypress Journeys` job. The VitePress suite exists because Mermaid
renders into SVG at runtime in the browser; jsdom/Vitest/Jest cannot validate SVG layout or Vite dependency
prebundling. Install scripts are skipped on install, so a fresh clone needs the binary and the test browser once:

```bash
pnpm --filter @smmachine/webapp exec cypress install
pnpm --filter @smmachine/webapp cy:install-browser   # Chrome for Testing
```

Runs target Chrome for Testing (pinned, built for automation). See `apps/webapp/cypress/README.md` and
`apps/docs/cypress/README.md` for overrides (`E2E_BROWSER`, `E2E_CHROME_PATH`).

### Documentation

Documentation is part of the definition of done — every user-facing change updates its feature page in the same
change. Never rely on a reviewer to remember it.

```bash
# Regenerate the metric catalog table + CSV used by the docs
pnpm docs:metrics

# Fail when the committed catalog artifacts are stale
pnpm docs:metrics:check

# Verify catalog sync and build the VitePress site
pnpm docs:check

# Start VitePress dev server
pnpm docs
```

Docs are served at `http://localhost:5173` by default and also start with `pnpm dev` alongside the REST API and
webapp. The full metric catalog on `apps/docs/features/metric-catalog.md` is generated from
`packages/core/src/domain/metrics/`; rerun `pnpm docs:metrics` whenever the catalog changes and commit the regenerated
files.

### Building a released documentation version locally

To inspect the docs of an older release, check out the commit tagged for that release and build its docs project. Each
row lists the commit from `chore: tagged version <version>`; releases up to `0.11.0` kept their documentation in
`docs/vitepress`, while current development uses `apps/docs`. Releases before `0.2.0` have no documentation site.

```bash
git worktree add ../smm-docs-v0.9.0 7ee45963
cd ../smm-docs-v0.9.0/docs/vitepress
pnpm install
pnpm docs:build      # builds the site into .vitepress/dist
pnpm docs:preview    # serves the built site
# or: pnpm docs:dev # start the VitePress dev server
```

The docs project is standalone (its own `package.json` and lockfile), so `pnpm install` runs inside the worktree and
does not touch the monorepo install. Remove the worktree afterwards with `git worktree remove ../smm-docs-v0.9.0`.

| Version | Commit |
| --- | --- |
| 0.11.0 | 70604bd0 |
| 0.10.0 | df3ed977 |
| 0.9.0 | 7ee45963 |
| 0.8.2 | 96b67a83 |
| 0.8.1 | 5efde05d |
| 0.8.0 | baafd064 |
| 0.7.0 | 71857050 |
| 0.6.22 | 10c9526b |
| 0.6.21 | 816910cb |
| 0.6.20 | be83647c |
| 0.6.19 | 679ceb9c |
| 0.6.18 | f24937ef |
| 0.6.17 | 1dd73131 |
| 0.6.16 | 197c83d5 |
| 0.6.15 | 88792e72 |
| 0.6.14 | 8989e055 |
| 0.6.13 | 63953ac0 |
| 0.6.12 | d4fe22ec |
| 0.6.11 | 01b4e176 |
| 0.6.10 | 511a6e9f |
| 0.6.9 | c13a6bd1 |
| 0.6.8 | edf7cb0e |
| 0.6.7 | c5c0dbc3 |
| 0.6.6 | f1e5b2b1 |
| 0.6.5 | 50d97f75 |
| 0.6.4 | cfd2a38c |
| 0.6.3 | 982358e2 |
| 0.6.2 | f7896f26 |
| 0.6.1 | 1d803051 |
| 0.6.0 | 5e07ef87 |
| 0.5.26 | d453ac8d |
| 0.5.25 | e5c2a0d1 |
| 0.5.24 | e18a02a6 |
| 0.5.23 | 1a90c5fd |
| 0.5.22 | 6a2ca950 |
| 0.5.21 | c22ffc1a |
| 0.5.20 | 58b541be |
| 0.5.19 | 8f3d57e7 |
| 0.5.18 | 5a967916 |
| 0.5.17 | 97b2ae5f |
| 0.5.16 | 51185a46 |
| 0.5.15 | 88100011 |
| 0.5.14 | bd6ff071 |
| 0.5.13 | 338b32d7 |
| 0.5.12 | 777c9acb |
| 0.5.11 | e1e20904 |
| 0.5.10 | 1510e63f |
| 0.5.9 | 5490eb19 |
| 0.5.8 | d35d61d1 |
| 0.5.7 | 57ecbed5 |
| 0.5.6 | 0ffbf326 |
| 0.5.5 | 5c7a1190 |
| 0.5.4 | a15cef4e |
| 0.5.3 | 9d19880d |
| 0.5.2 | 75fcd666 |
| 0.5.1 | 4ae35e4f |
| 0.5.0 | 79215e62 |
| 0.4.2 | 3c393048 |
| 0.4.1 | 6d4ed044 |
| 0.4.0 | 47732d7e |
| 0.3.0 | 912f92cf |
| 0.2.0 | b71524be |

The `0.6.19` documentation source (`679ceb9c`) has an unclosed frontmatter block in `docs/vitepress/index.md`, so its
build fails.

### Targeted workspace commands

```bash
pnpm --filter @smmachine/core build
pnpm --filter @smmachine/cli test
pnpm --filter @smmachine/rest lint
pnpm --filter @smmachine/webapp build
```

### Common workflows

**Adding a new CLI command:**

1. Add domain logic to `packages/core/src/domain/` (service + types)
2. Add CLI command to `apps/cli/src/commands/`
3. Register it in `apps/cli/src/index.ts`
4. Add REST endpoint to `apps/rest/src/controllers/` (if needed)
5. Register the metric in `packages/core/src/domain/metrics/` when the command exposes a metric surface, then run `pnpm docs:metrics`
6. Update VitePress docs in `apps/docs/features/`
7. Build and test: `pnpm build && pnpm test`

**Adding a new provider (e.g., a new git platform):**

1. Create provider client in `packages/core/src/providers/<provider>/`
2. Implement the fetch repository interface
3. Wire it into the owning domain slice factory (`packages/core/src/domain/<area>/factories/`) or `packages/core/src/infrastructure/repository-factory.ts`
4. Add configuration handling in `Configuration` class

**Adding a new Engineering Health metric:**

1. Add the adapter in `packages/core/src/engineering-health/adapters/`
2. Register it in `packages/core/src/engineering-health/registry.ts`
3. Expose it through the CLI/REST endpoints if needed
4. Add its catalog entry in `packages/core/src/domain/metrics/` and run `pnpm docs:metrics`

## Codebase Architecture

### Architecture diagrams (start here)

`internal-docs/architecture/` holds the C4 diagrams as Mermaid sources. They render directly on GitHub, so read them in place.
They are contributor documentation and are intentionally not part of the VitePress site, which documents product usage.

| Level                      | Answers                                                   | File                                                                       |
| -------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1 — System context         | Who uses SMM and which external systems it talks to       | [level-1-system-context.md](internal-docs/architecture/level-1-system-context.md)   |
| 2 — Containers             | Which apps and libraries exist, and which one may write   | [level-2-containers.md](internal-docs/architecture/level-2-containers.md)           |
| 3 — Core components        | Domain slices, providers, Engineering Health, persistence | [level-3-components-core.md](internal-docs/architecture/level-3-components-core.md) |
| 3 — Application components | CLI, REST, webapp and MCP internals                       | [level-3-components-apps.md](internal-docs/architecture/level-3-components-apps.md) |
| Dynamic views              | Order of calls for the three main flows                   | [dynamic-views.md](internal-docs/architecture/dynamic-views.md)                     |
| Deployment                 | Published CLI stack vs local development                  | [deployment.md](internal-docs/architecture/deployment.md)                           |

Read them in that order on your first pass. Update the affected diagram in the same pull request that changes the
architecture.

### Dependency graph

```
@smmachine/utils  (no deps)
       ↓
@smmachine/core   (depends on @smmachine/utils)
       ↓
apps/cli   apps/mcp   apps/rest
                          ↑ (HTTP/JSON)
                      apps/webapp
```

`apps/cli` also depends on `@smmachine/mcp` so `smm mcp server start` can boot the server. `apps/webapp` talks to the
REST API over HTTP and has no runtime workspace dependency on `@smmachine/core`.

### Key patterns

- **Services** (`packages/core/src/domain/<area>/services/`) — Business logic, no I/O. Accept typed filters and return domain types.
- **Repositories** (`packages/core/src/providers/` for fetch, `packages/core/src/domain/<area>/repositories/` for read) — Data access and caching. Fetch repositories call external APIs; read repositories serve cached data.
- **Factories** (`packages/core/src/domain/<area>/factories/`, `packages/core/src/engineering-health/factory.ts`, `packages/core/src/infrastructure/repository-factory.ts`) — Wire configuration and create repository/service instances.
- **Commands** (`apps/cli/src/commands/`) — Commander.js command definitions. Thin layer that parses options and calls services.
- **Webapp server layer** (`apps/webapp/server/api/*.ts`) — The only place that calls the REST API.

### Module system

The monorepo uses a mix of module systems:

| Package          | Type                                                |
| ---------------- | --------------------------------------------------- |
| `apps/cli`       | CommonJS (bundled by tsup for Node.js distribution) |
| `apps/mcp`       | CommonJS (bundled by tsup)                          |
| `apps/rest`      | CommonJS (tsc for production and dev watch)         |
| `apps/webapp`    | ESM (Next.js)                                       |
| `packages/core`  | CommonJS                                            |
| `packages/utils` | CommonJS                                            |

## Testing

### Test framework

- **Vitest** (`^5.0.5`) — used by `apps/cli`, `apps/mcp`, `apps/rest`, `packages/core`, `packages/utils`
- **Jest** (30.x) — used by `apps/webapp` (via `next/jest`)
- **bashunit** — CLI acceptance tests in `apps/cli/e2e`
- **Cypress** (16.x) — webapp e2e journeys in `apps/webapp/cypress` (MSW running against the Next.js server) and VitePress Mermaid rendering checks in `apps/docs/cypress`

### Running tests

```bash
# All workspaces
pnpm test

# Single workspace
pnpm --filter @smmachine/core test
pnpm --filter @smmachine/cli test
pnpm --filter @smmachine/mcp test

# With coverage
pnpm --filter @smmachine/core test:coverage

# Watch mode
pnpm --filter @smmachine/core exec vitest --watch
```

### Merged coverage for SonarQube

`pnpm run coverage:all` collects each workspace's `lcov.info` and merges it into `coverage/lcov.info`. The merge script rewrites every `SF:` path to be relative to the repository root (for example `packages/core/src/domain/...`) so SonarQube can resolve coverage across workspaces. `sonar-project.properties` declares production sources under `sonar.sources`, test code under `sonar.tests` (with `sonar.test.inclusions` for co-located tests), and points `sonar.javascript.lcov.reportPaths` at the merged report.

### Mutation testing

Stryker runs per workspace through `pnpm --filter <workspace> test:mutation`; the shared options live in
`stryker.base.config.mjs` and each workspace's `stryker.config.mjs` adds its own overrides. In CI the `mutation` job
calls `scripts/mutation-changed.sh`, which mutates only the source files a change touched:

```bash
# Full mutation run for one workspace
pnpm --filter @smmachine/rest test:mutation

# Changed-files-only run, as CI does it
BASE_REF=origin/main bash scripts/mutation-changed.sh apps/rest @smmachine/rest

# Full run regardless of the diff
STRYKER_FULL=1 BASE_REF= bash scripts/mutation-changed.sh apps/rest @smmachine/rest
```

- The workspace `mutate` patterns are the single source of truth for the mutable surface:
  `scripts/mutation-file-list.mjs` intersects the changed files with them (honoring `!` negations), so files the config
  negates never reach Stryker
- Entry points and wiring that no test imports are negated in the config — `src/index.ts`, `src/main.ts` and
  `src/bin.ts` in the shared list, plus the REST swagger and Nest logger adapters in `apps/rest/stryker.config.mjs`. Add
  a negation there when you add another file no test can import; otherwise the workspace fails with
  `ConfigError: No tests were executed` as soon as that file is the only source file a change touches
- `vitest.related` stays enabled so coverage is mapped per test, which means a mutated file must be reachable from a
  test file. When a change introduces a source file no test imports yet, the script reports a warning annotation and
  skips mutation testing instead of failing the job
- A change that only touches negated files exits immediately with a notice

### Test conventions

- Test files live in `__tests__/` directories within each workspace; `packages/core` colocates them per domain slice and provider
- File pattern: `*.test.ts`
- Vitest globals are enabled (`describe`, `it`, `expect` available without import)
- Shared Vitest config lives in `vitest.base.config.ts`
- `packages/core` runs with `isolate: false` (see `packages/core/vitest.config.ts`) so one worker reuses its module registry across files; never add module-level `vi.mock(...)` there — inject the collaborator instead (see `CommitTraverser`, `GitCloneService`, `SonarqubeMeasuresClient` dependency hooks) or later files inherit the mock
- Provider integration tests mock HTTP with MSW (`msw` + `msw/node`), never real Jira/GitHub/GitLab/SonarQube endpoints; see the `tdd` skill for the canonical setup
- All test data, provider API responses, batches, and in-memory repositories use the shared builders (`packages/core/src/test/domain/domain-builders.ts`, `packages/core/src/test/domain/configuration-builder.ts`, `packages/core/src/test/github/github-builders.ts`, `packages/core/src/test/repositories/repository-builders.ts`, `packages/core/src/test/infrastructure/mock-logger-builder.ts`, `apps/webapp/__tests__/builders/`). Do not declare ad-hoc fixture helper functions (`createX()`, `makeX()`, local `buildX()` wrappers or batch factories) or inline response payloads in test files — extend the shared builder module, including batch builders (for example `GitHubIssueBatchBuilder`) for multi-item API pages

### Writing tests

```typescript
// Example test structure
describe('PRsService', () => {
  it('calculates average open days correctly', async () => {
    // ...
  });
});
```

## Linting and Formatting

### ESLint

```bash
# All workspaces
pnpm lint

# Single workspace
pnpm --filter @smmachine/cli lint
```

Key rules (from `eslint.config.mjs`):

- `@typescript-eslint/no-explicit-any`: error
- `@typescript-eslint/no-unused-vars`: error (prefix with `_` to ignore)
- `prettier/prettier`: error
- `no-console`: warn (only `console.warn` and `console.error` allowed)
- `@typescript-eslint/no-floating-promises`: error

### Readability guardrails

`eslint.config.mjs` and `apps/webapp/eslint.config.mjs` enforce ratchet limits on cyclomatic complexity, function
length, file length, statement count, nesting depth, and parameter count. The current limits sit just above the
largest existing offenders so the tree starts green; they exist to prevent new code from getting worse while the
existing hotspots are refactored down.

Lower these limits as the codebase shrinks (for example after each readability refactor) until they reach the
steady-state targets:

| Scope | complexity | max-depth | max-params | max-statements | max-lines-per-function | max-lines |
| --- | --- | --- | --- | --- | --- | --- |
| root `src/**/*.ts` | 21 | 4 | 12 | 120 | 900 | 2400 |
| `apps/webapp` app/components/server/lib | 60 | 4 | 7 | 75 | 500 | 1000 |
| steady-state target | 15 | 3 | 5 | 40 | 60 | 500 |

### Prettier

```bash
# Check formatting
pnpm exec prettier --check .

# Fix formatting
pnpm exec prettier --write .

# Stage + fix (via lint-staged, runs automatically on commit)
```

Configuration (`.prettierrc.json`):

```json
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2
}
```

### Pre-commit checks

Lint-staged runs automatically on commit via `.lintstagedrc.json`:

- `*.{ts,tsx}` → `eslint --fix` + `prettier --write`
- `*.{json,md}` → `prettier --write`

## Docker

The project includes Docker support for running services locally and publishes a standalone application image to
Docker Hub.

### Published image

`marabesi/software-metrics-machine:latest` is built from the root `Dockerfile` and pushed by the manual
`.github/workflows/publish-docker.yml` workflow (`workflow_dispatch`). The image installs the packed `smm` CLI and
runs `smm dashboard serve` by default:

```bash
docker run --rm -it -p 3000:3000 -p 3001:3001 -v smm-data:/data marabesi/software-metrics-machine:latest
```

Data and `smm_config.json` live under `/data` (`SMM_STORE_DATA_AT`). Override the command to use the CLI directly, for
example `docker run --rm -it -v smm-data:/data marabesi/software-metrics-machine:latest smm project configure`.
Publishing requires the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository secrets.

### docker-compose.yml

```bash
# Start full stack (SonarQube + API + webapp)
docker compose up

# Start only SonarQube (for local code analysis)
docker compose up sonarqube
```

Services:

- **SonarQube** — port 9000, `sonarqube:26.12.0.136340-community`
- **API** — port 8000, `node:26-slim`
- **Webapp** — port 3000, `node:26-slim`

### CLI command for SonarQube analysis

```bash
# Run local SonarQube analysis via Docker
smm sonarqube analysis run
```

## Pull Request Process

### Checklist before opening

1. Branch is rebased or up to date with `main`.
2. Run `pnpm test` — all tests pass.
3. Run `pnpm lint` and `pnpm typecheck` — zero errors and zero warnings.
4. Run `pnpm build` — builds successfully.
5. Run `pnpm docs:check` — the metric catalog artifacts are current and the VitePress site builds.
6. Relevant documentation is updated (`apps/docs/`, and `internal-docs/architecture/` for structural changes).
7. New CLI commands, REST routes, MCP tools, dashboard cards, metrics, and configuration options are documented in `apps/docs/features/`, and the architecture diagrams still match.

### Pre-submission sanity check

```bash
pnpm test
pnpm run clean:full && pnpm install && pnpm run build
```

> `clean:full` removes all `node_modules` and performs a clean install. Use it to verify your changes work in a fresh environment.

### PR description template

```
## What changed
[Describe the changes in 1-2 sentences]

## Why it changed
[Motivation, bug reference, or feature request link]

## How it was validated
[Test output, manual verification steps, screenshots]
```

### Review process

Maintainers will review your PR and may request changes. Please:

- Address feedback with follow-up commits (no need to squash).
- Keep discussions focused on the code.
- Respond to reviews in a timely manner.

### After merge

Your changes will be included in the next release. The package is published to npm as `@smmachine/launcher`.

## Contribution Guidelines

- Keep changes focused and scoped to a single feature or fix.
- Add or update tests for behavior changes.
- Update docs when public behavior, commands, or architecture changes.
- Preserve existing project conventions and folder boundaries.
- Follow the existing module system (CommonJS for CLI/core/utils, ESM for webapp).
- Do not add new runtime dependencies without discussion.
- Use the pnpm catalog (`pnpm-workspace.yaml`) for dependency versions instead of hardcoding them.

### What not to do

- Do not commit secrets, tokens, or `.env` files.
- Do not add files to the npm package without updating `package.json` `files` field.
- Do not change the module system of existing packages (CJS ↔ ESM) without discussion.
- Do not introduce new build tools without a clear rationale.

## Troubleshooting

### Build failures after pulling changes

```bash
pnpm install                    # Update lockfile if dependencies changed
pnpm build                      # Full rebuild
```

### "Cannot find module @smmachine/core"

The workspace packages need to be built first:

```bash
pnpm --filter @smmachine/utils build
pnpm --filter @smmachine/core build
```

### ESLint errors on code you didn't change

```bash
pnpm run lint -- --fix                      # Re-run lint
```

### Tests failing due to missing test data

Some tests require cached data in `SMM_STORE_DATA_AT`. Set it to a directory with pre-fetched data, or run the corresponding fetch commands first:

```bash
SMM_STORE_DATA_AT=./.data smm change-requests fetch
SMM_STORE_DATA_AT=./.data smm pipelines fetch
```

### pnpm version mismatch

```bash
corepack enable
corepack prepare pnpm@12.31.0 --activate
```

### SQLite data queries

The project database is SQLite (`smm.sqlite`), so you can open it directly with any SQLite client (e.g. `sqlite3 smm.sqlite`) to inspect or fix data issues. The database file lives in `SMM_STORE_DATA_AT`.

**List all tables**

```sql
SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name;
```

**Check which migrations have been applied**

```sql
SELECT * FROM smm_schema_migrations ORDER BY applied_at;
```

**Inspect namespaces and record counts per table**

```sql
-- Generic / singleton records
SELECT namespace, COUNT(*) AS count FROM repository_records GROUP BY namespace ORDER BY namespace;

-- Change requests (pull requests / merge requests)
SELECT namespace, COUNT(*) AS count FROM change_requests GROUP BY namespace ORDER BY namespace;

-- Change request comments
SELECT namespace, COUNT(*) AS count FROM change_request_comments GROUP BY namespace ORDER BY namespace;

-- Commits
SELECT namespace, COUNT(*) AS count FROM commits GROUP BY namespace ORDER BY namespace;

-- Pipeline runs
SELECT namespace, COUNT(*) AS count FROM pipeline_runs GROUP BY namespace ORDER BY namespace;

-- Pipeline jobs
SELECT namespace, COUNT(*) AS count FROM pipeline_jobs GROUP BY namespace ORDER BY namespace;
```

**Check the most recent records stored for a namespace**

```sql
-- Replace '<your-namespace>' with the namespace value shown above
SELECT id, state, created_at, merged_at, stored_at
FROM change_requests
WHERE namespace = '<your-namespace>'
ORDER BY stored_at DESC
LIMIT 20;

SELECT hash, author, timestamp, stored_at
FROM commits
WHERE namespace = '<your-namespace>'
ORDER BY stored_at DESC
LIMIT 20;
```

**Find duplicate or stale records**

```sql
-- Duplicate change requests by number within a namespace
SELECT namespace, number, COUNT(*) AS cnt
FROM change_requests
GROUP BY namespace, number
HAVING cnt > 1;

-- Pipeline runs with no conclusion (still in progress / stuck)
SELECT namespace, id, status, conclusion, run_started_at, stored_at
FROM pipeline_runs
WHERE conclusion IS NULL OR conclusion = ''
ORDER BY run_started_at DESC;
```

**Delete all records for a specific namespace (reset and re-fetch)**

```sql
-- Run the appropriate DELETE for the data type you want to reset:
DELETE FROM repository_records          WHERE namespace = '<your-namespace>';
DELETE FROM change_requests             WHERE namespace = '<your-namespace>';
DELETE FROM change_request_comments     WHERE namespace = '<your-namespace>';
DELETE FROM commits                     WHERE namespace = '<your-namespace>';
DELETE FROM pipeline_runs               WHERE namespace = '<your-namespace>';
DELETE FROM pipeline_jobs               WHERE namespace = '<your-namespace>';
```

After deleting, re-run the relevant CLI fetch command to repopulate:

```bash
SMM_STORE_DATA_AT=./.data smm change-requests fetch
SMM_STORE_DATA_AT=./.data smm pipelines fetch
```

**Inspect CodeMaat tables**

```sql
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_code_churn;
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_author_churn;
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_entity_churn;
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_file_coupling;
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_layered_coupling;
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_age;
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_entity_effort;
SELECT COUNT(*), MIN(fetched_at), MAX(fetched_at) FROM codemaat_entity_ownership;
```

**Inspect SonarQube tables**

```sql
SELECT namespace, COUNT(*) AS count, MIN(fetched_at), MAX(fetched_at)
FROM sonarqube_measures GROUP BY namespace;

SELECT namespace, COUNT(*) AS count, MIN(fetched_at), MAX(fetched_at)
FROM sonarqube_component_tree GROUP BY namespace;

SELECT namespace, COUNT(*) AS count, MIN(fetched_at), MAX(fetched_at)
FROM sonarqube_historical_measures GROUP BY namespace;
```

**Reset a failed migration (use with caution)**

If a migration was partially applied and left the schema in a broken state, remove its entry so it runs again on the next startup:

```sql
DELETE FROM smm_schema_migrations WHERE migration_id = '<migration-id>';
```

## License

MIT — by contributing, you agree your contributions are licensed under the repository license. See [LICENSE](LICENSE).
