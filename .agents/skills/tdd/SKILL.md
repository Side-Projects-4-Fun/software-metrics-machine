---
name: tdd
description: "Test-Driven Development workflow for Software Metrics Machine behavioral code changes. Covers test frameworks (Vitest 5.x for CLI/MCP/REST/core/utils, Jest 30.x for webapp, bashunit + Cypress for e2e), MSW-backed provider integration tests, test patterns (describe/it, mandatory shared builder modules with no local fixture helpers, mocks via vi.fn), test commands, coverage requirements, and the Red-Green-Refactor cycle. USE FOR: writing tests for behavioral code changes, write tests, run tests, test this, add behavior tests, integration tests, MSW, msw, mock provider API, testing, coverage, behavioral TDD, test-driven development, vitest, jest, test pattern, test convention. DO NOT USE FOR: content-only updates such as documentation pages, README or VitePress prose, metric-reference URLs, labels, targets, citation metadata, static catalog copy, generated content, or configuration values; linting (use lint skill), building (use build commands directly), debugging production issues."
---

# TDD Skill — Software Metrics Machine

## Test Frameworks

| Workspace | Framework | Config |
|-----------|-----------|--------|
| `packages/core` | Vitest 5.x | `vitest.config.ts` (extends `vitest.base.config.ts`) |
| `packages/utils` | Vitest 5.x | `vitest.config.ts` (extends `vitest.base.config.ts`) |
| `apps/cli` | Vitest 5.x | `vitest.config.ts` |
| `apps/mcp` | Vitest 5.x | `vitest.config.ts` |
| `apps/rest` | Vitest 5.x | `vitest.config.ts` |
| `apps/webapp` | Jest 30.x | `jest.config.ts` (via `next/jest`) |
| `apps/webapp` e2e | Cypress 16.x | `cypress.config.ts` |

### Vitest base config (`vitest.base.config.ts`)
- `pool: 'forks'`, `fileParallelism: false`
- Test pattern: `**/__tests__/**/*.test.ts`
- Coverage: v8 provider, excludes `node_modules/`, `dist/`, test files
- `testTimeout: 20000`
- Globals enabled (`describe`, `it`, `expect`, `vi`)

### Workspace overrides
- `packages/core` sets `isolate: false`: one worker reuses its module registry across all test files (~18s → ~4s for 81 files)
- Consequence: a module-level `vi.mock('...')` in a core test file stays active for every file that runs afterwards in that worker. Never mock whole modules in `packages/core`; inject the collaborator through the class's optional dependencies parameter instead (`CommitTraverser`, `GitCloneService`, `SonarqubeMeasuresClient`) or use MSW for HTTP
- Other workspaces keep per-file isolation, so file-scope `vi.mock(...)` is still fine there

### Webapp Jest config
- Environment: `jsdom`
- Setup: `jest.setup.ts` (provides global mocks for `next/navigation` and `next/headers`)
- Module alias: `@/` maps to `<rootDir>/`
- Imports via `next/jest`
- `clearMocks: true` — mock call/instance state is auto-cleared between tests; do NOT call `jest.clearAllMocks()` manually
- `testPathIgnorePatterns` excludes `__tests__/builders/` and `__tests__/utils/` from test discovery

## Test Commands

```bash
pnpm test                          # all workspaces (via turbo)
pnpm --filter @smmachine/core test # single workspace
pnpm --filter @smmachine/cli test
pnpm --filter @smmachine/mcp test
pnpm --filter @smmachine/rest test
pnpm --filter @smmachine/webapp test
pnpm --filter @smmachine/utils test
pnpm --filter @smmachine/core exec vitest run --coverage  # with coverage
pnpm --filter @smmachine/core exec vitest run --reporter=verbose
pnpm run test:cli:acceptance       # bashunit CLI e2e (apps/cli/e2e)
pnpm --filter @smmachine/webapp cy:run  # Cypress webapp e2e
```

## Test Location Convention

Tests live in `__tests__/` directories alongside their source. In `packages/core`, each domain slice and provider owns
its tests:

```
packages/core/src/domain/change-requests/__tests__/
  change-requests-service.test.ts
  change-requests-repository-sqlite.test.ts
packages/core/src/providers/github/__tests__/
  fetch-pull-requests-repository.test.ts
packages/core/src/infrastructure/__tests__/
  configuration-repository.test.ts
```

Apps keep a top-level `__tests__/` directory (`apps/cli/__tests__/`, `apps/mcp/__tests__/`, `apps/rest/__tests__/`,
`apps/webapp/__tests__/`), and CLI acceptance tests live in `apps/cli/e2e/`.

## Test Patterns

### Structure
```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('ServiceName', () => {
  let service: ServiceName;
  let mockRepo: IRepository;

  beforeEach(() => {
    mockRepo = { /* vi.fn() mocks */ };
    service = new ServiceName(mockRepo);
  });

  it('should ...', async () => {
    const result = await service.doSomething();
    expect(result).toBeDefined();
  });
});
```

### Mocking
- Use `vi.fn()` for mock functions
- Use `vi.fn(async () => value)` for async mocks
- **ALL mocked data and mocks MUST go through builders** — never inline mock data or repository mocks directly in test files
- Use in-memory repository builders (`ReadPullRequestsRepositoryBuilder`, `PipelinesRepositoryBuilder`, `RepositoryBuilder<T>`) — these create real implementations, not mocks. If your test needs to spy on method calls, wrap with `vi.spyOn()` in the test itself.

### Builder Pattern (REQUIRED)
All test data, provider API responses, batches, and in-memory repositories MUST be created through shared builders. Do NOT inline mock objects or raw data in test files, and do NOT define local fixture helper functions (`createPullRequest()`, `makeIssue()`, `createIssueBatchEndingAfter()`, or similar) inside a test file. If a builder is missing a field or scenario, extend the shared builder module with a `with...()` method or a new builder class and use it from the test.

**Domain data builders** (`packages/core/src/test/domain/domain-builders.ts`, `packages/core/src/test/domain/configuration-builder.ts`):
```typescript
import { CommitBuilder, PipelineRunBuilder } from '../../test/domain/domain-builders';
import { TestConfigurationBuilder } from '../../test/domain/configuration-builder';

const run = new PipelineRunBuilder()
  .withId('run-1')
  .withStatus('completed')
  .withConclusion('success')
  .withBranch('main')
  .build();

const config = new TestConfigurationBuilder().withGetPathFromGitProvider(tempDir).build();
```

**GitHub API response builders** (`packages/core/src/test/github/github-builders.ts`):
```typescript
import {
  PullRequestJsonResponseBuilder,
  PullRequestCommentJsonResponseBuilder,
  GitHubIssueJsonResponseBuilder,
  GitHubIssueBatchBuilder,
  GitHubIssueCommentJsonResponseBuilder,
} from '../../test/github/github-builders';

const rawPr = new PullRequestJsonResponseBuilder()
  .withAuthor('alice')
  .withLabels([{ id: '1', node_id: '', url: '', name: 'bug', color: '', default: false, description: '' }])
  .withCreatedAt('2026-05-10T00:00:00Z')
  .build();

const issue = new GitHubIssueJsonResponseBuilder()
  .withId(1)
  .withNumber(10)
  .withState('open')
  .withIssueFieldValues([
    { issue_field_id: 1, issue_field_name: 'Effort', data_type: 'number', value: 8 },
  ])
  .build();

const page = new GitHubIssueBatchBuilder()
  .withCount(100)
  .withLastCreatedAt('2026-06-01T00:00:00.000Z')
  .build();
```

**In-memory repository builders** (`packages/core/src/test/repositories/repository-builders.ts`):
```typescript
import {
  ReadPullRequestsRepositoryBuilder,
  PipelinesRepositoryBuilder,
  RepositoryBuilder,
} from '../../test/repositories/repository-builders';

// IReadPullRequestsRepository (real in-memory impl)
const prRepo = new ReadPullRequestsRepositoryBuilder()
  .withPullRequests([prDetails1, prDetails2])
  .build();
const service = new PRsService(prRepo);

// IPipelinesRepository (real in-memory impl)
const pipelineRepo = new PipelinesRepositoryBuilder()
  .withPipelineRuns([run1, run2])
  .build();
const pipelinesService = new PipelinesService(pipelineRepo);

// Generic IRepository<T> (real in-memory impl)
const commitRepo = new RepositoryBuilder<Commit>()
  .withLoadAll([commit1, commit2])
  .build();
const pairingService = new PairingIndexService(commitRepo);

// If spying is needed, use vi.spyOn() in the test — builders never use vi.fn():
const spy = vi.spyOn(prRepo, 'loadPrsWithFilters');
```

### Integration tests with MSW (REQUIRED)

Any test that exercises a provider HTTP API (Jira, GitHub, GitLab, SonarQube) MUST use
[MSW](https://mswjs.io/) with `msw/node`. Never call a real service, never require network access, and never gate
tests behind credential or `RUN_*_INTEGRATION_TESTS` environment variables.

Add `msw` as a `catalog:` devDependency to the workspace if it is missing (core, CLI, REST and MCP already have it).

Canonical structure:

```typescript
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { JiraIssuesClient } from '../jira-client';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';

const BASE_URL = 'https://jira.example.com';
const SEARCH_URL = `${BASE_URL}/rest/api/3/search/jql`;
const logger = new MockLoggerBuilder().build();
const client = new JiraIssuesClient(BASE_URL, 'user@example.com', 'token', 'PROJ', logger);
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('JiraIssuesClient', () => {
  it('maps a provider response', async () => {
    server.use(
      http.get(SEARCH_URL, () =>
        HttpResponse.json({ issues: [{ key: 'PROJ-1', fields: { summary: 'Fix' } }], total: 1 })
      )
    );

    const issues = await client.fetchIssues();

    expect(issues[0]).toMatchObject({ id: 'PROJ-1', title: 'Fix' });
  });

  it('asserts the outgoing request', async () => {
    let receivedJql = '';
    server.use(
      http.get(SEARCH_URL, ({ request }) => {
        receivedJql = new URL(request.url).searchParams.get('jql') ?? '';
        return HttpResponse.json({ issues: [], total: 0 });
      })
    );

    await client.fetchIssues({ status: 'Done' });

    expect(receivedJql).toContain('status = "Done"');
  });
});
```

Rules:

- `onUnhandledFrame: 'error'` is mandatory. It turns any unmocked call into a failing test.
- Declare handlers per test with `server.use(...)`; rely on `afterEach(resetHandlers)` for isolation.
- Read request details from `request.url` / `request.json()` when the test needs to assert a query, JQL string, body, or header.
- Model pagination by branching on `startAt` / `page` query params and returning two pages.
- Model auth and failure paths with `HttpResponse.json(body, { status: 401 })` and `new HttpResponse(null, { status: 404 })`.
- Use builders for every provider payload — never keep fixture helper functions local to the provider test file. If the payload or batch needs something new, extend `packages/core/src/test/github/github-builders.ts` (or the matching shared builder module) and use it from the MSW handler.
- Webapp Cypress already uses its own MSW server (`apps/webapp/cypress/mocks/`); keep that setup and do not reintroduce `cy.intercept`.
- In webapp Cypress, every endpoint ANY visited route fetches must have a fixture in `apps/webapp/cypress/mocks/` (`rest-fixtures.mjs` per pathname, `pipelineDetectorResponses` + handler for query-param-keyed endpoints); an `[MSW] Warning: intercepted a request without a matching request handler` in `cy:run` output is a missing fixture, not noise. Fixture data must be realistic and internally consistent (totals = sum of series, percentages = underlying ratios, summary agrees with detail rows), never arbitrary or random placeholders.
- A real-API test is never an acceptable alternative. Delete or convert `it.skipIf(!process.env.RUN_..._INTEGRATION_TESTS)` suites.

### Assertions
- Prefer specific expectations over generic ones
- Validate field types, ranges, and formats (e.g. regex for date strings)
- Use `expect.objectContaining()` and `expect.arrayContaining()` for partial matching
- **Never use meaningless assertions** like `expect(container).toBeInTheDocument()` or `expect(document.body).toBeInTheDocument()` — they always pass and verify nothing. Assert the actual rendered content, element state, or role instead.

### Webapp test conventions (REQUIRED)

#### Builder pattern for webapp test data
All webapp test data MUST be created through the builders in `apps/webapp/__tests__/builders/builders.ts`. Do NOT inline config objects, report entries, saved filters, or filter state directly in test files.

```typescript
import {
  DashboardConfigurationBuilder,
  SavedFilterBuilder,
  ReportEntryBuilder,
  DashboardFiltersBuilder,
} from '../builders/builders';

// DashboardGlobalConfiguration — replaces inline mockConfig objects
const config = new DashboardConfigurationBuilder()
  .withGithubRepository('acme/widgets')
  .withDeploymentFrequencyTargets([{ pipeline: '.github/workflows/deploy.yml', job: 'deploy' }])
  .build();

// SavedFilterEntry — replaces inline filter objects and makeFilter() helpers
const filter = new SavedFilterBuilder()
  .withId('f-pipelines')
  .withName('CI Main')
  .withSection('pipelines')
  .withFilters(new DashboardFiltersBuilder().withStartDate('2026-01-01').build())
  .build();

// ReportEntry — replaces inline report objects and makeReport() helpers
const report = new ReportEntryBuilder()
  .withId('r1')
  .withName('Sprint 42')
  .withSections([{ section: 'pipelines', savedFilterId: 'f-pipelines' }])
  .withDateWindows([{ startDate: '2026-06-01', endDate: '2026-06-07', label: 'Week 1' }])
  .build();
```

When adding a new builder, follow the naming convention: `{TypeName}Builder` with `with{FieldName}()` methods returning `this` for chaining, and a `build(): TypeName` method that returns a shallow clone.

#### Shared provider setup
All webapp tests that render components MUST use `renderWithProviders()` from `apps/webapp/__tests__/utils/test-providers.tsx`. This mounts all required providers (ConfigurationProvider, ProjectsProvider, FiltersProvider, LinkBuilderProvider) in one call.

```typescript
import { renderWithProviders } from '../utils/test-providers';

// Default — uses DashboardConfigurationBuilder defaults
renderWithProviders(<MyComponent />);

// With options
renderWithProviders(<MyComponent />, {
  config: new DashboardConfigurationBuilder().withGithubRepository('acme/widgets').build(),
  initialFilters: new DashboardFiltersBuilder().withStartDate('2026-01-01').build(),
  projects: [{ github_repository: 'acme/widgets' }],
  initialActiveProject: 'acme/widgets',
});
```

Do NOT manually wrap components with individual providers in test files — use `renderWithProviders()` to avoid repetition and ensure all required context is present.

#### Global mocks (jest.setup.ts)
`jest.setup.ts` provides global mocks for `next/navigation` and `next/headers`. Do NOT re-declare `jest.mock('next/navigation', ...)` or `jest.mock('next/headers', ...)` in individual test files. If a test needs custom mock return values (e.g. `usePathname` returning a specific path), use `jest.requireMock('next/navigation')` to access and configure the existing mock:

```typescript
const navigation = jest.requireMock('next/navigation');
navigation.usePathname.mockReturnValue('/dashboard/pipelines');
```

#### Mock clearing
The Jest config has `clearMocks: true` which auto-clears all mock calls, instances, and results before every test. Do NOT call `jest.clearAllMocks()` or `mockFn.mockClear()` manually in `beforeEach` blocks. Keep `beforeEach` only for setting up mock return values.

#### userEvent over fireEvent
Prefer `userEvent` over `fireEvent` for simulating user interactions. `userEvent` fires the full sequence of events a real user would trigger (focus, keyDown, keyUp, etc.) while `fireEvent` only dispatches a single event.

```typescript
import userEvent from '@testing-library/user-event';

// Keyboard: focus the element, then dispatch
screen.getByRole('button', { name: /Next/ }).focus();
await userEvent.keyboard('{ArrowRight}');

// Clicks, typing, etc.
await userEvent.click(screen.getByRole('button', { name: /Save/ }));
await userEvent.type(screen.getByLabelText('Name'), 'hello');
```

Keep `fireEvent` only when `userEvent` cannot simulate the scenario (rare edge cases).

#### userEvent timeout (jsdom)
`userEvent.type()` simulates per-character typing which is slow under jsdom. Tests that perform multiple sequential `userEvent.type()` or `userEvent.click()` calls may exceed the default 5000ms Jest timeout. Set a higher per-test timeout for these tests:

```typescript
it('persists manual window dateWindows', async () => {
  // ... multiple userEvent.type() calls ...
}, 15000); // increase timeout for slow jsdom typing
```

#### Console suppression utility
When a test intentionally triggers `console.error` (e.g. testing error boundaries or context-missing throws), use the shared `suppressConsoleError()` utility instead of inline `jest.spyOn`:

```typescript
import { suppressConsoleError } from '../utils/suppress-console';

it('throws when used outside provider', () => {
  const suppression = suppressConsoleError();
  expect(() => renderHook(() => useFilters())).toThrow('useFilters must be used within a FiltersProvider');
  suppression.restore();
});
```

#### User flow tests
User flow tests live in `apps/webapp/__tests__/dashboard-pages/` and test complete user journeys across multiple components (e.g. report creation, multi-window editing, dashboard navigation). They verify behavior at the journey level rather than implementation details, giving confidence to refactor components without breaking tests. Flow tests MUST use `renderWithProviders()` and builders for all test data.

#### No `as never`, `as unknown`, or `as const` type casts
Do NOT use `as never`, `as unknown`, or `as const` to bypass TypeScript when mocking API return values, unless the user explicitly asks for it. If mock data shape doesn't match the API type, either adjust the mock data to match, annotate the fixture with the real type, or add a properly typed builder. Type casts hide type mismatches and make refactoring harder.

## Coverage

Coverage config is inherited from `vitest.base.config.ts`:
- Provider: `v8`
- Reporters: `text`, `json`, `html`, `lcov`
- Coverage excludes: `node_modules/`, `dist/`, `**/__tests__/**`, `**/*.test.ts`, `**/*.d.ts`

Run with: `pnpm --filter <workspace> exec vitest run --coverage`

## When Not to Use TDD

Apply TDD only when a change alters executable behavior: feature logic, bug behavior, API contracts, validation, or data transformations.

Do not use Red-Green-Refactor — and do not add tests solely to pin content — for content-only changes such as:

- documentation pages, README text, or VitePress prose
- metric-reference labels, citation URLs, target descriptions, or catalog copy
- generated documentation or CSV content
- configuration values or static fixtures with no behavioral logic change

Make these edits directly and verify them with the relevant schema/content checks plus `pnpm lint`, `pnpm typecheck`, `pnpm build`, and the relevant docs/catalog checks (`pnpm docs:check` or `pnpm docs:metrics:check`).

## Red-Green-Refactor Workflow

1. **Red** — Write a failing test first for a behavioral change (assert the expected behavior before implementing)
2. **Green** — Write minimal code to make the test pass
3. **Refactor** — Clean up the implementation while keeping tests green

## Guidelines

- Write tests for all new features and behavioral bug fixes
- Do not add tests that merely snapshot documentation text, URLs, labels, or other content-only data
- Use `describe`/`it` blocks (not `test`)
- Tests must be deterministic (no reliance on external APIs or network)
- Provider integration tests MUST mock HTTP with MSW (`msw/node`), not real endpoints or env-gated suites — see
  "Integration tests with MSW" above
- Integration tests go in `__tests__/providers/<name>/*.integration.test.ts` or `.test.ts`
- Prefix unused callback params with `_` (consistent with ESLint rule)
- Do NOT add `"type": "module"` to `packages/core` or `packages/utils` — this breaks Vitest
- **All test data, provider API responses, and in-memory repositories MUST go through shared builders** — never create inline data objects or ad-hoc fixture helper functions like `createPullRequest()`, `makeIssue()`, `createIssueBatch...()`, or local `buildX()` wrappers in a test file. Use the shared builder modules under `packages/core/src/test/` (`domain/domain-builders.ts`, `domain/configuration-builder.ts`, `github/github-builders.ts`, `repositories/repository-builders.ts`, `infrastructure/mock-logger-builder.ts`) and `apps/webapp/__tests__/builders/`. If a builder doesn't exist for your type or needs a new field/scenario, add a `with...()` method or builder class to the shared module — never create local helpers, and never copy inline payloads between tests.
- **Builders must NEVER use `vi.fn()`** — they create real objects (plain data objects, in-memory implementations). If a test needs to spy on method calls or mock specific behavior, use `vi.spyOn()` or `vi.fn()` directly in the test file.
- When adding a new builder, follow the naming convention: `{TypeName}Builder` with `with{FieldName}()` methods returning `this` for chaining, and a `build(): TypeName` method that returns a shallow clone (`{ ...this.data }`). For multi-item API payloads add a batch builder (for example `GitHubIssueBatchBuilder` with `withCount()`, `withStartId()`, `withCreatedAt()`, `withLastCreatedAt()`) instead of loops or `Array.from` in tests.
- Do NOT mock components under `@/components/` or reactjs hooks.
- Do NOT use map, filters, for loops, or `Array.from` in test code. Use builders to create test data and repositories instead. Prefer jest.each, vitest.each, or parameterized tests for multiple scenarios.
