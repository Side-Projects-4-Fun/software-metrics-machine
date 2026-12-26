# ADR 0009: Domain Detectors — Pattern-Based Classification

Date: 2026-11-16

Status: Proposed

## Context

Every metrics area in SMM currently reduces its data to a number or a severity. The domain services
(`ChangeRequestsService`, `PipelinesService`, `SonarQubeService`, …) aggregate records into scalars,
distributions, tables and series; the `*-evaluation-service.ts` files (`change-request-evaluation-service`,
`code-evaluation-service`, …) run threshold-based "signal detectors" that emit bottleneck signals with a
severity. There is no first-class way to answer a *classification* question such as:

> Do the tickets in this project follow BDD style, and which ones do not?
> What is a cycle time for a commit?
> What is the proportion of test suites that runs successfully vs failure?
> What is the flakiness ratio failure?

Answering that today would mean writing a bespoke, single-purpose script: a regex over issue descriptions,
a manual split into "matches" and "does not match", a hand-computed percentage, and a one-off printout.
Nothing makes that pattern reusable, testable, catalogued, or available on every surface (CLI, REST, MCP,
webapp). The same shape of question recurs per domain — "does this change request have a test plan?", "is
this commit a hotfix?", "is this pipeline job a deployment?" — but each would be built from scratch.

The user-facing requirement for the first detector (BDD style on tickets) is explicit:

- apply pattern matching to decide whether a ticket follows BDD style;
- report the percentage of tickets that follow the pattern and the percentage that do not;
- list the tickets that follow and the tickets that do not.

The existing building blocks that this decision must compose with are:

- the metric catalog (`packages/core/src/domain/metrics/metric-catalog.ts`) — static, typed metric identity
  with surface declarations and bidirectional surface-coverage tests
  ([ADR 0007](0007-metric-catalog-as-static-data.md));
- the engineering-health module (`packages/core/src/engineering-health/`) — the precedent for a
  cross-cutting computation framework with a registry, an orchestrator, adapters and a factory;
- the per-domain slice layout (`packages/core/src/domain/<area>/{services,repositories,factories}/`);
- the data-mutability boundary: the CLI is the only write-capable app; REST, MCP and the webapp are
  read-only.

## Decision

We introduce **detectors** as a new, cross-cutting way of processing already-fetched domain data: pure,
stateless classifiers that partition a collection into *matching* and *non-matching* items and report the
split with percentages and the two item lists.

### 1. A detector is a pure, stateless classification over already-fetched domain data

A detector takes an input (most commonly a collection of one domain item type) and returns a report
classifying each item as *matching* or *non-matching*. It performs no I/O, does not fetch, does not write,
does not generate snapshots, and does not mutate caches. Detectors are the complement of the existing
evaluation services: evaluation services reduce data to *threshold-based severity signals* (bottlenecks),
while detectors reduce data to a *binary classification with enumeration*.

Detectors may consume more than one collection, or a history window, as long as that input is already
fetched and cached (see §3 and the flaky-test example in §8). The classified "item" may be a derived record
— a test step reconstructed from pipeline history, for example — rather than a raw domain record.

Detectors can be described by the behaviour they use. These labels are descriptive and not mutually
exclusive — a single detector may combine them freely:

- **Pattern matching** — regex / Gherkin / glob over item text (the BDD detector, and test-smell via static
  analysis).
- **Rule-based** — arbitrary pure logic over one or more inputs (thresholds, ratios, bespoke computations).
- **History / correlation** — cross-run behaviour over a window (the flaky-test detector, §8).
- **Capability / presence** — whether a configured job/target exists in the data (the mutation-test and
  deploy-job detectors, §9).

Configuration is an input, not a detector kind. A detector that needs a config-driven pattern (for example a
regex from `smm_config.json`) reads the configuration while assembling its input, then applies the match —
no separate "custom rule" detector or combination layer is needed. The per-domain factories own that input
assembly (§5).

Detectors are standalone: they classify and report a match split, and do not compute a rating or score or
feed any specific assessment model. Any scoring or aggregation belongs to a separate consumer that combines
detector reports.

This makes detectors legal to run on every surface under the existing mutability boundary — the CLI (after
fetch), REST, MCP and the webapp can all run them over cached data without violating the read-only rule.

### 2. Cross-cutting contract, per-domain implementations

Detectors are a way to derive metrics, so they live in the existing metric namespaces and are enumerated
through the metric catalog — there is no separate detector registry. The cross-cutting module holds only the
shared contract and helpers:

```
packages/core/src/detectors/
  types.ts             # Detector<TItem, TInput>, DetectionReport<TItem>, DetectionMatch, evidence types
  pattern-matcher.ts   # shared regex/Gherkin matching helper
  detector-bindings.ts # detector catalog id → typed runner (defines which catalog ids are detectors)
  index.ts             # barrel
```

Concrete detectors are co-located with the domain they classify, mirroring how each domain already owns its
services and factories:

```
packages/core/src/domain/issues/detectors/
  bdd-style-detector.ts
  index.ts             # createIssuesDetectors(...) -> detector instances
```

Each domain exposes a `create<Area>Detectors(...)` factory that injects the domain's read repository and
configuration and returns its detector instances. This mirrors `IssuesFactory` / `ChangeRequestFactory` and
keeps the cross-cutting module free of any domain dependency. `packages/core/src/detectors/` depends only on
the domain *types* it is given; the per-domain factories own the wiring.

Enumeration comes from the catalog: the detector catalog ids are the keys of `detector-bindings.ts`, so the
CLI/REST/MCP surfaces list detectors the same way they list metrics. This replaces the earlier
`DetectorRegistry` idea — the catalog already provides identity and enumeration, and the bindings provide
invocation, so a second registry would only duplicate them.

### 3. The generic contract

```ts
// packages/core/src/detectors/types.ts

/** A detector belongs to one metric-catalog namespace (never `eh`, which is cross-domain). */
export type DetectorNamespace = Exclude<MetricNamespace, 'eh'>;

export interface DetectionEvidence {
  /** Stable key of the pattern/heuristic that matched (when a named pattern is used). */
  patternId?: string;
  /** Human-readable explanation of what matched. */
  description: string;
  /** Optional capture groups extracted from the item. */
  captures?: Record<string, string>;
  /** Optional detector-defined structured evidence (e.g. a pass/fail run history). */
  details?: Record<string, unknown>;
}

export interface DetectionMatch<TItem> {
  item: TItem;
  evidence: DetectionEvidence;
}

export interface DetectionReport<TItem> {
  detectorId: string;
  namespace: DetectorNamespace;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  /** matchedCount / total, in [0, 1]; `NaN` only when `total` is 0. */
  matchRate: number;
  /** matchRate × 100, rounded for presentation. */
  matchPercent: number;
  matched: Array<DetectionMatch<TItem>>;
  unmatched: TItem[];
  /** Optional detector-specific presentation summary. */
  summary?: Record<string, unknown>;
}

/**
 * A detector classifies items of type `TItem` and returns a report over the
 * whole input.
 *
 * `TInput` defaults to `TItem[]` — the common single-collection case — so a
 * simple detector is written as `Detector<Issue>` and its `detect` receives
 * the `Issue[]` collection directly. Detectors that need several collections
 * or a history window declare a composite input instead (flaky-test, §8).
 */
export interface Detector<TItem, TInput = TItem[]> {
  readonly id: string;          // matches a MetricCatalog id, e.g. 'issue-bdd-style'
  readonly namespace: DetectorNamespace;
  readonly description: string;
  detect(input: TInput): DetectionReport<TItem>;
}
```

`TItem` is a generic type parameter supplied by each detector implementation; it is the element type being
classified (`Issue`, `TestExecutionResult`, …), not something the framework fixes. `TInput` is the full input
the detector receives, and it defaults to `TItem[]`.

`detect` is called **once with the whole collection** (or composite input) and returns a report covering every
item — it is not invoked per item. For the BDD case:

```ts
const detector: Detector<Issue> = new BddStyleDetector();
const report: DetectionReport<Issue> = detector.detect(issues); // issues: Issue[]
// report.matched   -> DetectionMatch<Issue>[]  (issues that follow the pattern)
// report.unmatched -> Issue[]                  (issues that do not)
```

The contract is intentionally generic about *how* an item matches. Pattern matching (regex, Gherkin clause
detection, glob) is the motivating case, but a detector may use any pure rule (thresholds, heuristics,
lookups). A shared `pattern-matcher.ts` helper lets regex-based detectors share one implementation rather
than each rolling its own.

Because `TInput` is opaque to the framework, a generic per-domain entry point returns
`DetectionReport<unknown>`: one domain can hold detectors for different item types (flaky tests classify
`TestExecutionResult`; the deploy detector classifies deployment targets), so a single return type cannot
name the item. For example `runPipelinesDetector(id, filters): Promise<DetectionReport<unknown>>` resolves
the detector, assembles its input from the pipeline read repository and configuration, and returns the
report. Typed internal access goes through `detector-bindings.ts`, which maps each id to a runner whose
`DetectionReport<TItem>` is known. The report is a presentation record (counts, percentages,
matched/unmatched rows) and is serialized at the CLI/REST/MCP boundary.

### 4. Built-in detectors are catalogued, not ad hoc

Each *built-in* detector is a metric-catalog entry, so it inherits stable identity, typed bindings, the
references page, `docs:metrics`, and the surface-coverage tests from
[ADR 0007](0007-metric-catalog-as-static-data.md). Detector IDs are namespaced
with their domain (`issue-`, `cr-`, `code-`, `sq-`, `arch-`, `pl-`) and use `shape: 'record'` (the report
is a record, not a scalar or series). The `computation.evidence`, `computation.formula`, and
`computation.notation` fields describe what the detector matches and how it splits the collection.

A `METRIC_IMPLEMENTATIONS`-style binding (`detector-bindings.ts` in `packages/core/src/detectors/`) maps
each detector catalog id to the detector factory/service that produces it, so a typo fails the build and a
missing/orphan binding fails the build — the same guarantees the metric catalog already provides.

### 5. Wiring

- Per-domain: `create<Area>Detectors(readRepository, configuration)` returns that domain's detector
  instances, taking the same `Configuration`, `Logger`, and `TimeZoneProvider` used by the engineering-health
  factory.
- Bindings: `detector-bindings.ts` maps each detector catalog id to a typed runner
  (`runPipelinesDetector(id, filters)`, `runIssuesDetector(id, filters)`, …) that assembles the detector's
  input from the domain's read repositories and configuration, then calls `detect`.

There is no `DetectorRegistry` and no orchestrator. Detector identity and enumeration come from the metric
catalog (§4); invocation comes from the per-domain bindings. A separate registry would duplicate the catalog
and the bindings without adding anything.

### 6. Surfaces

Detectors surface as a `detect` operation on each existing domain group, listed alongside that group's
existing subcommands (for example next to `smm issues fetch`, or next to `smm change-requests summary`):

**CLI**

```bash
smm issues detect bdd-style
smm issues detect              # lists the detectors available for the issues domain
smm change-requests detect <id>
smm pipelines detect flaky-tests
```

**REST** (read-only)

```http
GET /issues/detect?detector=bdd-style
GET /change-requests/detect?detector=<id>
GET /pipelines/detect?detector=flaky-tests
```

**MCP** (read-only tools)

```
smm_detect_issues({ detector: 'bdd-style' })
smm_detect_change_requests({ detector: '<id>' })
smm_detect_pipelines({ detector: 'flaky-tests' })
smm_detect_code({ detector: 'test-smells' })
```

All four are declared in the catalog entry's `surfaces` field, so the existing surface-coverage tests
enforce that the CLI command, REST route and MCP tool exist and stay in sync. The webapp consumes the same
REST route through `pipelineAPI.detectFlakyTests` and renders the report on the pipelines dashboard, so it
shows detector results without adding a write path.

### 7. BDD detector as the first reference implementation

`issue-bdd-style` (namespace `issue`, shape `record`) applies pattern matching to the issue description
(falling back to the title when no description is present) and classifies an issue as *following BDD style*
when it contains `Given`, `When`, and `Then` clauses (case-insensitive, Gherkin-style). The report returns:

- `matchPercent` / `matchRate` — the share of issues that follow BDD style;
- `matched` — the BDD-following issues, each with evidence naming the clauses found;
- `unmatched` — the issues that do not, listed so they can be triaged.

The exact clause threshold (all three required versus any) is an implementation detail owned by the
detector, documented in its catalog `computation` fields and covered by unit tests. Because its input is a
single collection, it implements `Detector<Issue>` and `detect` receives `Issue[]` directly.

### 8. Flaky-test detector as the second reference implementation

`pl-flaky-tests` (namespace `pl`, shape `record`) classifies test steps as *flaky* or *stable* from the
pipeline history. It needs two things the BDD detector does not: a **configured definition of the test
job**, and a **history window** across runs.

The test job is declared in `smm_config.json`, using the same `{ pipeline, job }` target shape as
`deployment_frequency_targets` ([ADR 0008](0008-multi-provider-issues.md)'s provider-neutral pipeline model already filters runs by workflow
path and job name):

```json
{
  "deployment_frequency_targets": [{ "pipeline": ".github/workflows/ci.yml", "job": "deploy" }],
  "test_targets": [{ "pipeline": ".github/workflows/ci.yml", "job": "test", "kind": "unit" }]
}
```

`test_targets` selects the *job*; each of that job's `steps` is one "test execution result", so no new
ingestion path or test-artifact parser is required — the outcome already exists as `PipelineStep.conclusion`
in the cached pipeline history. The optional `kind` is a defined type rather than free text: `unit`,
`integration`, `e2e`, `acceptance`, `functional`, `component`, `contract`, `regression`, `smoke`, `performance`, or
`accessibility`; invalid values are rejected when `smm_config.json` is loaded. The detector derives its item and
declares a composite input:

```ts
// TestTarget = { pipeline: string; job: string; kind?: TestTargetKind }
// TestTargetKind = 'unit' | 'integration' | 'e2e' | 'acceptance' | 'functional' | 'component' | 'contract' | 'regression' | 'smoke' | 'performance' | 'accessibility'

// derived item — one test step in one run of a configured test job
interface TestExecutionResult {
  workflowPath: string;
  jobName: string;
  stepName: string;
  conclusion: string; // success | failure | cancelled | skipped | timed_out
  runId: string;
  runNumber: number;
  runAttempt: number;
  completedAt?: string;
}

interface FlakyTestInput {
  targets: TestTarget[];        // from smm_config.json test_targets
  runs: PipelineRun[];          // cached pipeline history
  minRuns?: number;             // a test must be observed in at least this many runs
  startDate?: string;
  endDate?: string;
}

// classified item — one test step aggregated across runs
interface FlakyTestStep {
  workflowPath: string;
  jobName: string;
  stepName: string;
  runs: number;
  successes: number;
  failures: number;
  flakeRate: number;
  rerunFlake: boolean;
  rerunTransition?: { failedAttempt: number; passedAttempt: number };
  outcomes: string[];
  history: TestExecutionResult[];
}

class FlakyTestDetector implements Detector<FlakyTestStep, FlakyTestInput> {
  detect(input: FlakyTestInput): DetectionReport<FlakyTestStep> {
    // 1. for each target, keep runs whose path matches target.pipeline, locate
    //    every matching job (one per attempt), and flatten that job's steps into
    //    TestExecutionResult rows carrying the job's runAttempt and commit;
    // 2. group rows by (workflowPath, jobName, stepName);
    // 3. a step is flaky when its conclusions across the window include both
    //    success and failure, and it appears in at least minRuns runs;
    // 4. a step is a rerun flake when, within the same run/commit, an earlier
    //    attempt failed and a later attempt succeeded;
    // 5. matched = flaky FlakyTestStep entries, unmatched = stable ones.
  }
}
```

The report is the same shape as BDD's: `matchPercent` is the share of test steps that are flaky, `matched`
lists the flaky steps with evidence (`details` carries the pass/fail run history, run ids, and flake rate),
and `unmatched` lists the stable steps.

Rerun detection is provider-aware at the ingestion layer but provider-agnostic in the detector. GitHub reruns
keep the same `run_id` and `head_sha` and bump `run_attempt`; the jobs endpoint exposes per-attempt jobs with
`filter=all`. The detector anchors on `run_id` (same commit ⇒ no code change) and flags a step when an earlier
attempt failed and a later attempt passed. The report adds `rerunFlake` and `rerunTransition` and a
`rerunFlakySteps` summary count, while the existing cross-run oscillation rule is unchanged. For providers where
a retry creates a new pipeline id on the same commit (GitLab), the same definition can be applied by grouping on
`commit` instead of `run_id` in a follow-up.

This generalizes the framework in three ways that BDD alone would not surface:

- **Composite input.** `TInput` is a two-source input (targets + history) rather than a bare collection.
- **Derived item identity.** The classified item (`TestExecutionResult`) is reconstructed from pipeline
  history and keyed by `(workflowPath, jobName, stepName)`, not a raw record id.
- **Configuration over discovery.** The detector's *what to scan* (which job is the test job) comes from
  `smm_config.json`, mirroring `deployment_frequency_targets`, rather than being hardcoded or inferred.

The `test_targets` field is additive to `ISmmProjectConfig`, follows the existing `ConfigurableDeploymentFrequencyTarget`
pattern (`packages/core/src/infrastructure/configuration.ts`), and is read through a `Configuration.getTestTargets()`
accessor — no new schema, migration, or provider work.

The test-step aggregation (`collectTestStepStats`) is shared: `pl-test-failure-rate` reuses the same
`test_targets` and step history, and classifies each step by its failure rate (`failures / runs`) rather than by
oscillation. It also reports the overall failure rate across the assessed runs in its `summary`.

`pl-test-suite-duration` reuses the same `test_targets` and run filtering, but measures each configured job's
start-to-completion time instead of its steps. Because every target is reported independently, a project that
splits its tests into unit/service/UI jobs gets one duration entry per configured suite.

### 9. Job-capability detectors reuse the deployment-frequency target pattern

Two planned detectors answer a *presence* question rather than a content or behaviour question: does the
project's pipeline include a mutation-testing job, and does it include a deploy job? Both classify the same
way — *matched* when a run in the history contains the configured job, *unmatched* otherwise — and both take
their target from configuration, never from inference.

They extend the `{ pipeline, job }` target shape already used by `deployment_frequency_targets`:

| Detector | Detects | Config field |
| --- | --- | --- |
| `pl-flaky-tests` | test steps that oscillate pass/fail across runs | `test_targets` |
| `pl-mutation-test` | a mutation-testing job is present in the pipeline | `mutation_test_targets` |
| `pl-deploy-job` | a deploy job is present in the pipeline | `deployment_frequency_targets` (existing) |

`mutation_test_targets` is additive to `ISmmProjectConfig` and mirrors `ConfigurableDeploymentFrequencyTarget`
exactly (same `{ pipeline, job }` shape, same accessor pattern — `Configuration.getMutationTestTargets()`).
The deploy detector reuses the existing `deployment_frequency_targets` field rather than introducing a
duplicate.

This is the second generalisable use of the same shape (three fields now: deploy, test, mutation-test). A
future `job_targets: [{ pipeline, job, kind }]` list could consolidate them, but that consolidation is
explicitly **out of scope** here: `deployment_frequency_targets` is an established field, and the
`AGENTS.md` rule against compatibility shims argues for doing any such rename atomically, in a follow-up ADR
addendum, rather than piecemeal.

### 10. Planned detectors

Detectors are standalone (§1). The planned inventory is:

| Detector | Domain (namespace) | Kind | Config |
| --- | --- | --- | --- |
| `issue-bdd-style` | issues (`issue`) | pattern matching | — |
| `issue-author-proportion` | issues (`issue`) | rule-based | — |
| `issue-spike-proportion` | issues (`issue`) | pattern matching | — |
| `issue-bug-ratio` | issues (`issue`) | pattern matching / rule-based | — |
| `issue-scope-updates` | issues (`issue`) | rule-based (timestamps) | — |
| `issue-commit-ticket-linkage` | issues (`issue`) | pattern matching | — |
| `cr-test-file-review-comments` | change requests (`cr`) | pattern matching | — |
| `pl-flaky-tests` | pipelines (`pl`) | history / correlation | `test_targets` |
| `pl-integration-test-executions` | pipelines (`pl`) | history / correlation | `test_targets` with `kind: integration` |
| `pl-test-failure-rate` | pipelines (`pl`) | history / correlation | `test_targets` |
| `pl-test-suite-duration` | pipelines (`pl`) | history / correlation | `test_targets` |
| `pl-test-suite-continuity` | pipelines (`pl`) | history / correlation | `test_targets` |
| `code-test-smells` | code (`code`) | external analysis (AromaDr) | `aromadr_url` |
| `code-one-to-one-test-files` | code (`code`) | rule-based (file organization) | — |
| `pl-mutation-test` | pipelines (`pl`) | capability / presence | `mutation_test_targets` |
| `pl-deploy-job` | pipelines (`pl`) | capability / presence | `deployment_frequency_targets` |

Built-in detector names are provisional until confirmed.

### 11. Test-smell detector via pluggable providers

`code-test-smells` (namespace `code`, shape `record`) answers *how many test smells exist in the test
suite*. Unlike the issue and pipeline detectors, its input is test source code, and detecting AST-level
smells reliably across languages is not something SonarQube provides: SonarQube exposes test-execution
metrics and a handful of test-scoped lint rules, but no aggregate test-smell taxonomy, and it excludes
test code from normal code metrics by default.

The detector therefore integrates **AromaDr**, the reference implementation of the AromaLIA approach
(SBES 2025). AromaDr parses C#, Java, JavaScript, TypeScript and Python test files into a
language-agnostic test model and applies ten rule-based smells: Assertion Roulette, Conditional Test
Logic, Duplicate Assert, Empty Test, Exception Handling, Ignored Test, Magic Number, Redundant Print,
Sleepy Test and Unknown Test.

The integration follows the SonarQube layering:

- `ITestSmellProvider` is the provider contract: a `provider` id, the `targets` it can analyze
  (`{ language, framework }` pairs), and `detectFileTestSmells` that returns a normalized per-file result.
- `TestSmellProviderRegistry` resolves a provider for a given `(language, framework)` pair; the
  `TestSmellProviderFactory` instantiates the known providers.
- `AromaDrTestSmellProvider` is the built-in provider — it calls `POST /file-test-smells/detect` and maps
  AromaDr's response onto the normalized model.
- `TestSmellFetchRepository` discovers test files under `git_repository_location`, dispatches each file to
  the provider that supports its language/framework, and persists a timestamped normalized analysis.
- `TestSmellRepository` reads the latest persisted analysis.
- `TestSmellsService` runs the pure `TestSmellsDetector` over the analysis.
- CLI `code detect test-smells` may fetch (or refresh) and persist; REST `GET /code/detect` and MCP
  `smm_detect_code` only read the persisted analysis, preserving the read-only boundary.

Adding another engine is an interface implementation, not a rewrite: a new library becomes a second
`ITestSmellProvider` added to the registry, declares the languages/frameworks it supports, and returns the
same normalized shape. The detector, discovery, persistence, and all surfaces stay unchanged.

The report's headline is `summary.smellCount` — every `(test, smell type)` occurrence counted once.
`summary.smellCounts` gives the per-type breakdown, while `matched` lists the affected tests and
`summary.testsWithSmells` / `summary.filesAnalyzed` describe the blast radius. Files that a provider cannot
parse are recorded with an `error` and counted in `summary.failedFiles` instead of failing the whole run.

### 12. Test-suite continuity detector

`pl-test-suite-continuity` (namespace `pl`, shape `record`) is a proxy detector for the goal "the test suite is run
continuously as part of the CI/CD pipeline". It reuses `test_targets` from `smm_config.json` and the cached pipeline
run history (including jobs). For each configured target, it selects workflow runs matching the target `pipeline` in
the requested window and measures the share of those runs that contain a job matching the target `job`:

`runCoverage = runsWithTargetJob / matchingWorkflowRuns`.

A target is continuous when at least one matching workflow run exists and `runCoverage >= minCoverage` (default
`1`, configurable through `--min-coverage`, `min_coverage`, or `minCoverage`). Matched items are continuous targets;
unmatched items have partial coverage or no matching runs. The summary reports `totalTargets`, `continuousTargets`,
`nonContinuousTargets`, `targetsWithoutRuns`, `totalWorkflowRuns`, and `minCoverage`, and each item carries the
matching run count, runs with the job, coverage, missing runs, and the `TestTargetKind` label. Continuity measures
presence/execution, not success; failure rates and flakiness remain separate detectors.

Surfaces: CLI `pipelines detect test-suite-continuity`, REST `GET /pipelines/detect?detector=test-suite-continuity`,
MCP `smm_detect_pipelines`, and the Test Suite Continuity card in the Pipelines dashboard. All surfaces are read-only
and reuse the existing cached pipeline history and event/date filters.

`cr-test-file-review-comments` (namespace `cr`, shape `record`) answers whether reviews cover test files as well as
production code. It classifies each review comment fetched from a pull or merge request by the repository file path
it is attached to and reports the share of comments made on test files (`matchPercent` / `summary.testFilePercent`),
the matched and non-matched comments, per-test-file comment counts, and how many change requests received test-file
comments.

Its input is the cached change request records and comments from `smm change-requests fetch` and
`smm change-requests fetch-comments`. `ChangeRequestComment` now carries the optional `path`, mapped from GitHub
pull request review comments and GitLab note positions, so the detector stays pure and provider-agnostic. Test-file
classification lives in the shared `isTestFilePath` helper under `packages/core/src/detectors/` and applies common
test directory and file naming conventions across languages; comments without a file path remain unmatched and are
counted in `summary.missingPathComments`.

Surfaces: CLI `change-requests detect test-file-review-comments`, REST `GET /change-requests/detect?detector=test-file-review-comments`,
MCP `smm_detect_change_requests`, and the Test File Review Comments card in the Change Requests dashboard. The REST
route returns the detector report directly, matching the other `/detect` endpoints. All surfaces are read-only and
accept the shared change request filters.

`code-one-to-one-test-files` (namespace `code`, shape `record`) measures whether tests are organized one-to-one with
production files. It reads the repository file tree under `git_repository_location` through the read-only
`RepositoryFileDiscovery` (skipping build and dependency directories) and passes the file paths to the pure
`OneToOneTestFilesDetector`. The detector classifies test files with the shared `isTestFilePath` rules and production
files by source-code extension, then pairs each test file to a production file by stripping test directories and
naming affixes (`*.test.ts`, `*.spec.ts`, `test_*.py`, `*_test.go`, `*Test.java`, `*_spec.rb`, and similar), checking
`src/test` → `src/main` layouts and common source roots, and finally falling back to a unique stem match. Ambiguous
test files remain orphan test files instead of being guessed.

The report marks a production file as matched when it maps to exactly one test file (1:1) and unmatched when it maps
to zero or multiple test files. Its summary adds `totalProductionFiles`, `totalTestFiles`, `oneToOnePairs`,
`oneToOnePercent`, `productionFilesWithoutTests`, `productionFilesWithMultipleTests`, `orphanTestFileCount`,
`orphanTestFiles`, and `testFilesPerProductionFile`.

Surfaces: CLI `code detect one-to-one-test-files`, REST `GET /code/detect?detector=one-to-one-test-files` (with
`include_only`/`ignore_files`), MCP `smm_detect_code` (with optional `includePatterns`/`ignorePatterns`), and the
1:1 Test File Mapping card in the Source Code dashboard. All surfaces are read-only and never persist snapshots or
caches.

### 13. Bug-ratio detector

`issue-bug-ratio` (namespace `issue`, shape `record`) answers what share of the tracked tickets are bugs. It takes
the cached issue records and classifies an issue as a bug when its title contains the word `bug` (case-insensitive,
word boundary, singular or plural) or when any label is `bug` (case-insensitive exact match). Description text is not
inspected.

The report's headline is `matchPercent` — the percentage of assessed tickets classified as bugs — together with
`matchedCount`; `matched` lists bug tickets with evidence recording whether the title and/or label matched, and
`summary` carries `bugTickets`, `nonBugTickets`, and `totalTickets`. The date, status, and label filters from the
shared issue repository apply.

Surfaces: CLI `issues detect bug-ratio`, REST `GET /issues/detect?detector=bug-ratio`, and MCP `smm_detect_issues`.
All surfaces are read-only.

### 14. Scope-updates detector

`issue-scope-updates` (namespace `issue`, shape `record`) reports tickets that were updated after creation using the
cached issue timestamps. A ticket matches when both `createdAt` and `updatedAt` are valid and `updatedAt` is strictly
later than `createdAt`. Tickets with missing or invalid timestamps are counted as unknown update status rather than
as updated; earlier or equal update timestamps are not treated as post-creation updates.

The report's headline is `matchPercent` — the share of assessed tickets updated after creation. `matched` lists the
updated tickets with evidence containing the creation and update timestamps plus elapsed days after creation, and
`summary` carries `totalTickets`, `ticketsUpdatedAfterCreation`, `ticketsNotUpdatedAfterCreation`, and
`unknownUpdateStatusTickets`. The date, status, and label filters from the shared issue repository apply.

Surfaces: CLI `issues detect scope-updates`, REST `GET /issues/detect?detector=scope-updates`, and MCP
`smm_detect_issues`. All surfaces are read-only.

### 15. Integration test executions detector

`pl-integration-test-executions` (namespace `pl`, shape `record`) reports execution counts for dedicated integration
test jobs. It filters configured `test_targets` to entries whose typed `kind` is `integration`, selects cached workflow
runs matching each target `pipeline` in the requested date/event window, and counts every job record whose name matches
the target `job`. A target is matched when it has at least one execution; targets with no matching runs or runs without
the job are unmatched.

Each item carries `workflowPath`, `jobName`, `kind: "integration"`, `runs`, `executions`, and `hasExecutions`. The
summary reports `configuredIntegrationTargets`, `targetsWithExecutions`, `targetsWithoutExecutions`, `totalExecutions`,
and `totalRuns` (unique matching workflow runs). `matchPercent` is the share of configured integration targets that
executed at least once; a configuration without integration targets yields `n/a` rather than a failure.

Surfaces: CLI `pipelines detect integration-test-executions`, REST
`GET /pipelines/detect?detector=integration-test-executions`, and MCP `smm_detect_pipelines`. All surfaces are
read-only and reuse cached pipeline history.

## Rationale

- **Classification is a first-class axis, not a script.** A generic `Detector<TItem, TInput>` with a
  standard report makes the BDD question reusable and lets every future detector share the report shape,
  the catalog identity, the bindings, and the surface wiring.
- **Cross-cutting contract, per-domain implementations.** The framework mirrors the engineering-health
  split of shared machinery in one module and domain adapters elsewhere, without introducing the rejected
  `MetricsOrchestrator` abstraction. The framework stays domain-agnostic; the per-domain factories own
  their repositories, so no cross-domain coupling is forced.
- **Composite inputs when needed, no framework change.** The default `TInput = TItem[]` keeps simple
  detectors trivial, while a detector that needs history or several collections declares its own input and
  a typed per-domain entry point assembles it. The framework itself stays static.
- **Configuration over discovery.** When a detector targets a subset of a domain (a specific test job, a
  deployment path), that target is declared in `smm_config.json` the way `deployment_frequency_targets`
  already are — it is never hardcoded and never inferred from data.
- **No parallel inventory.** Detectors are derived metrics in the existing namespaces, so identity and
  enumeration reuse the metric catalog and invocation reuses per-domain bindings — there is no second
  registry to keep in sync.
- **Catalogued by default.** Reusing the metric catalog means detectors get stable ids, the references
  page, generated docs and the surface-coverage tests for free, and a detector that is not bound or not
  surfaced fails the build instead of silently disappearing.
- **Read-only by construction.** Detectors are pure functions over cached data or read-only repository file listings,
  so REST, MCP and the webapp can run them without any write path, preserving the data-mutability boundary.
- **Enumeration, not just a ratio.** The report carries both item lists, satisfying the "list the tickets
  that follow and the ones that do not" requirement directly.

## Consequences

### Positive

- One reusable way to ask "which items match pattern X?" across every domain and surface.
- New detectors are additive: a contract implementation, a per-domain factory entry, a catalog entry, and a
  `detect` surface — no changes to the framework.
- Detector results are consistent across CLI, REST, MCP and (eventually) the webapp because they all run the
  same detector over the same cached data.
- Compile-time guarantees (typed bindings, coverage assertions) prevent orphan or uncatalogued detectors.

### Negative / trade-offs

- The framework and the first detector are new surface area that must be kept in sync with the catalog
  (`docs:metrics`), the CLI tree, REST route metadata and MCP tool array.
- Detectors recompute on every call rather than persisting results; acceptable because classification over
  cached records is cheap and avoids a new cache/snapshot layer (and any write-path concern).
- `DetectionReport<unknown>` at the generic per-domain entry point erases the item type; typed internal
  access goes through `detector-bindings.ts`, mirroring the trade-off already accepted by `Metric` and
  `EngineeringHealthRegistry`.
- Composite-input detectors (flaky-test) read the configured target from `smm_config.json`; a detector whose
  target is not configured produces an empty report rather than guessing.
- Detectors cannot be added through configuration: every detector is a built-in implementation with a
  catalog entry, a binding and a surface. Adding one requires a code change rather than a config edit.

### Neutral / follow-ups

- Detector results are not persisted and have no history/trend in this decision.
- The webapp surfaces detector results through the pipelines dashboard (a "Flaky Test Detection" card
  backed by `GET /pipelines/detect`); a dedicated cross-domain "detections" page remains a follow-up.
- Detectors are distinct from evaluation signals; no existing evaluation service is migrated.
- A `smm detect` top-level group is deliberately not introduced — detectors stay inside their domain groups.

## Alternatives considered

1. **Fold detectors into the existing evaluation services.** Rejected: evaluation services emit
   threshold-based severity signals (bottlenecks); detectors emit binary classification with enumeration.
   Conflating the two muddies both contracts and forces every detector to adopt severity semantics it does
   not need.

2. **A fully per-domain detector implementation with no shared framework.** Rejected: each domain would
   reimplement the report shape and surface wiring, guaranteeing drift. The shared contract is small and
   the engineering-health module already proves the cross-cutting pattern works.

3. **A dedicated `smm detect` top-level command group.** Rejected for the same reason as
   [ADR 0005](0005-metrics-beyond-average.md)'s rejected
   alternative 3: the domain-grouped layout is established, and the user wants detectors listed *within*
   each domain group, alongside `summary`/`fetch`, not in a separate group.

4. **A separate detector catalog/registry independent of the metric catalog.** Rejected: it duplicates the
   identity, binding and surface-coverage machinery that
   [ADR 0007](0007-metric-catalog-as-static-data.md) already provides, with no compensating
   benefit.

5. **Persist detector results to SQLite/JSON for trend analysis.** Rejected for now: it adds a write path
   and a schema/migration surface before any consumer needs history. Revisit if trend reporting is requested.

6. **A class-per-detector with runtime discovery (decorators/scanning).** Rejected on the same grounds as
   [ADR 0007](0007-metric-catalog-as-static-data.md)'s rejected alternatives: no runtime reflection, unreliable across the tsup-bundled and
   Next.js-standalone artifacts, and silent omission instead of a compile-time failure.

7. **Parse test artifacts into a dedicated test-results read model.** Rejected for this iteration: the
   flaky-test detector derives its items from the cached pipeline history (job step conclusions), and the
   test job is declared in `smm_config.json` rather than discovered from parsed output. A JUnit/XML parser
   and a `test-results` read repository would add an ingestion path, a cache and a schema before the
   config-declared job approach has been proven insufficient. Revisit only if test-case-level results are
   required.

8. **Hardcode or infer the test job.** Rejected: inference (e.g. "the job named `test`") is ambiguous and
   untestable across repositories, and hardcoding couples the detector to one project. Declaring
   `test_targets` in `smm_config.json` keeps the detector project-agnostic and consistent with
   `deployment_frequency_targets`.

9. **User-defined detectors declared in `smm_config.json`.** Rejected: a generic config-driven detector is
   unnecessary. Detectors are built-in, catalogued implementations; configuration is used only to supply
   targets (test, deploy, mutation-test jobs) to those detectors, not to define detector logic. A
   config-declared detector would also need its own identity, validation and surface handling outside the
   catalog.

## References

- [ADR 0007](0007-metric-catalog-as-static-data.md) — metric catalog as static data with typed implementation bindings.
- [ADR 0008](0008-multi-provider-issues.md) — multi-provider issue tracking; the `Issue`/`IssueComment` domain shapes.
- [ADR 0005](0005-metrics-beyond-average.md) — `smm prs` → `smm change-requests` rename and the domain-grouped layout precedent.
- `packages/core/src/engineering-health/` — registry/orchestrator/adapters/factory precedent.
- `packages/core/src/domain/issues/issues-repository.ts` — the read repository the BDD detector consumes.
- `packages/core/src/domain/pipelines/service.ts` — `DeploymentFrequencyTarget`; the config pattern that
  `test_targets` mirrors (`ConfigurableDeploymentFrequencyTarget` in
  `packages/core/src/infrastructure/configuration.ts`).
- `packages/core/src/domain/change-requests/services/change-request-evaluation-service.ts` — the existing
  signal-detector pattern that detectors deliberately complement rather than replace.
