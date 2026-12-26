# Metrics Catalog

Inventory of every metric type the application provides, each with a stable unique identifier.

> **Source of truth:** `packages/core/src/domain/metrics/metric-catalog.ts` (metadata) and
> `packages/core/src/domain/metrics/metric-implementations.ts` (service bindings). This page is the
> human-readable inventory; it is being migrated to generated output. See
> [ADR 0007](../adrs/0007-metric-catalog-as-static-data.md) for the design rationale.

## Implementation status

- Phase 0 (leaf import for `MetricMethod`) and Phase 1 (static catalog + typed implementation bindings +
  catalog tests) are implemented in `packages/core/src/domain/metrics/`.
- The catalog is exported from `@smmachine/core` as `METRIC_CATALOG` and `METRIC_IMPLEMENTATIONS`.
- `CatalogMetricId` is the derived ID union. It is temporarily named `CatalogMetricId` because
  `engineering-health/types.ts` already exports a `MetricId`; the two will be unified when Engineering Health
  adopts the catalog IDs.
- Discovery surfaces are live: `smm metrics list`, `GET /metrics`, and MCP `smm_list_metrics`.
- Forward surface-coverage tests check that every catalogued CLI command, REST route, and MCP tool exists.
- Reverse surface-coverage tests require every leaf CLI command, REST route, and MCP tool to be catalogued or
  explicitly allowlisted as non-metric.
- The webapp consumes `GET /metrics`: the root layout loads the catalog once per request (React `cache`) and the
  references page renders documented entries grouped by namespace.

## Identifier scheme

Keep the existing kebab-case style and add a domain namespace so IDs are globally unique:

```
<namespace>-<metric>        e.g. cr-review-time, pl-deployment-frequency, sq-coverage
```

Namespaces: `cr` (change requests), `pl` (pipelines), `code`, `sq` (SonarQube), `arch`, `issue`, `eh`
(engineering health).

## Computation metadata

Each entry carries a `computation` object so the answer to "how is this metric computed?" lives next to the
metric identity instead of in separate prose:

```ts
'cr-review-time': {
  // ...
  computation: {
    evidence: 'Merged or closed change requests with created and merged/closed timestamps, grouped by author.',
    formula: 'Computes days from creation to merge/close per change request, groups the samples by author, and applies the selected method.',
    notation: 'value(author) = mean(review_days)',
  },
}
```

- `evidence` identifies the input: the source records and fields the metric reads (Git provider, CodeMaat,
  SonarQube, architecture snapshot, Jira).
- `formula` describes the reduction from evidence to the reported value(s), including the statistical method or
  threshold when the metric is a distribution or evaluation.
- `notation` is the compact mathematical form of the same computation, using standard operators and symbols.
- All three fields are required and non-blank; `metric-catalog.test.ts` fails when any is empty.
- The generated CSV has `evidence`, `formula`, and `notation` columns, and every discovery surface
  (`smm metrics list`, `GET /metrics`, MCP `smm_list_metrics`, and the references page) renders them.

## Discovery

```bash
smm metrics list
smm metrics list --namespace eh --output json
smm metrics list --visibility internal
```

Equivalent surfaces: `GET /metrics?namespace=eh&visibility=public`, the MCP tool `smm_list_metrics`, and the
webapp `/references` page (documented metrics, grouped by namespace). On
every surface, omitting `visibility` means no filter (all 101 metrics); pass `public` or `internal` to narrow.

---

## 1. Change requests (`cr-`)

| ID                      | Metric                   | What it measures                                                                                                                                  | Surface                                                                                               |
| ----------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `cr-summary`            | Change request summary   | Totals, merged/open/closed, comments/CR, unique authors & labels, first/last CR, top themes (configurable word count), most commented, top commenter, time-to-first-comment | CLI `change-requests summary` · `GET /change-requests/summary` · MCP `smm_get_change_request_summary` |
| `cr-metrics`            | Change request metrics   | Aggregate open days, comments, lead time, label and comment summaries                                                                             | `GET /api/metrics/change-requests` · MCP `smm_get_change_request_metrics`                             |
| `cr-throughput`         | Throughput through time  | Opened vs closed per day/week/month                                                                                                               | CLI `through-time` · REST · MCP `smm_get_change_request_through_time`                                 |
| `cr-volume-by-author`   | Volume by author         | CR count per author                                                                                                                               | CLI `by-author` · REST · MCP                                                                          |
| `cr-review-time`        | Review time              | Days from open to review, per author; `average/median/p75/p90/p95/min/max`                                                                        | CLI `review-time` · REST · MCP                                                                        |
| `cr-open-time`          | Open time                | Days open per day/week/month, per method                                                                                                          | CLI `open-time` · REST · MCP                                                                          |
| `cr-comments-per-cr`    | Comments per CR          | Comment count distribution, per method                                                                                                            | CLI `comments` · REST · MCP                                                                           |
| `cr-comments-by-author` | Comments by reviewer     | Comment volume per reviewer                                                                                                                       | REST `comments-by-author` · MCP                                                                       |
| `cr-first-comment-time` | Time to first comment    | Hours to first comment per author                                                                                                                 | REST `first-comment-time` · MCP                                                                       |
| `cr-description-quality`| Description quality      | Weighted 0–100 score from length, structure, testing evidence, issue refs, links, code/screenshots; grade distribution, signal coverage, per-author averages, lowest/highest scoring CRs | CLI `description-quality` · REST `description-quality` · MCP `smm_get_change_request_description_quality` |
| `cr-test-file-review-comments` | Test file review comments | Share of pull/merge request review comments attached to test files, with per-test-file counts and matched comments | CLI `change-requests detect test-file-review-comments` · REST `/change-requests/detect` · MCP `smm_detect_change_requests` |
| `cr-metrics-by-week`    | Change requests by week  | Total/merged/closed/open, comments, openDays, leadTime per week                                                                                   | CLI `by-week` · MCP `smm_get_change_request_metrics_by_week`                                          |
| `cr-metrics-by-month`   | Change requests by month | Total/merged/closed/open, comments, openDays, leadTime per month                                                                                  | CLI `by-month` · MCP `smm_get_change_request_metrics_by_month`                                        |
| `cr-label-summary`      | Label distribution       | CR count per label                                                                                                                                | `getLabelSummaries` (inside summary)                                                                  |
| `cr-evaluation`         | Bottleneck signals       | `review_time`, `reviewer_workload`, `open_time`, `throughput`, `first_comment`, `comment_health`, `description_quality`                            | `GET /change-requests/evaluate` · MCP                                                                 |

## 2. Pipelines (`pl-`)

| ID                             | Metric                       | What it measures                                                                                                 | Surface                                                             |
| ------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `pl-summary`                   | Run summary                  | Total/in-progress/queued/successful/failed/cancelled/skipped/timed-out, success rate, duration (`value`), method | CLI `pipelines summary` · REST · MCP                                |
| `pl-status-counts`             | Runs by status               | Run count per run status                                                                                         | CLI `by-status` · REST                                              |
| `pl-job-status-counts`         | Jobs by status               | Job count per status                                                                                             | CLI `jobs-by-status` · REST                                         |
| `pl-run-duration`              | Run duration                 | Min/max/avg duration per workflow                                                                                | CLI `runs-duration` · REST                                          |
| `pl-runs-over-time`            | Runs over time               | Runs per period per workflow                                                                                     | CLI `runs-by` · REST                                                |
| `pl-jobs-summary`              | Job summary                  | Success/failure/rerun counts and rates per job                                                                   | CLI `jobs-summary` · REST                                           |
| `pl-job-duration`              | Job execution time           | Duration per job, per method                                                                                     | CLI `jobs-time-execution` · REST                                    |
| `pl-job-duration-by-day`       | Job time by day              | Daily job duration series                                                                                        | REST `jobs-time-execution-by-day`                                   |
| `pl-job-steps-duration`        | Step execution time          | Duration per pipeline step                                                                                       | CLI `jobs-steps-time` · REST                                        |
| `pl-job-steps-duration-by-day` | Step time by day             | Daily step duration series                                                                                       | REST `jobs-steps-time-by-day`                                       |
| `pl-reruns-by-day`             | Reruns by day                | Rerun count per day                                                                                              | REST `jobs-reruns-by-day`                                           |
| `pl-jobs-duration-by-workflow` | Duration matrix              | Job duration grouped by workflow                                                                                 | REST `jobs-duration-by-workflow`                                    |
| `pl-deployment-frequency`      | Deployment frequency (DORA)  | Deployments per day/week/month                                                                                   | CLI `deployment-frequency` · `GET /dora/deployment-frequency` · MCP |
| `pl-lead-time`                 | Lead time for changes (DORA) | Time from code commit to successful deploy, minutes (per deployment target) | CLI `lead-time`                                                     |
| `pl-evaluation`                | Pipeline signals             | `duration_top_job`, `stability_worst_job`, `rerun_analysis`, `slowest_workflow`, `job_overview`                  | `GET /pipelines/evaluate` · MCP                                     |
| `pl-flaky-tests`               | Flaky tests                  | Test steps in the configured test jobs that pass in some runs and fail in others, including failed reruns that pass on the same commit | CLI `pipelines detect flaky-tests`                                  |
| `pl-integration-test-executions` | Integration test executions | Executions of dedicated integration test jobs (configured `test_targets` with kind integration), with matching runs and targets without executions | CLI `pipelines detect integration-test-executions` · REST · MCP |
| `pl-test-failure-rate`         | Test failure rate            | Failure rate per test step in the configured test jobs, plus the overall failure rate                          | CLI `pipelines detect test-failure-rate` · REST · MCP               |
| `pl-test-suite-duration`       | Test suite duration          | Job execution time per configured test suite, with average, median, min, max and latest                      | CLI `pipelines detect test-suite-duration` · REST · MCP            |
| `pl-test-suite-continuity`     | Test suite continuity        | Proportion of configured test targets whose job runs in every matching pipeline run, with run coverage, missing runs and targets without runs | CLI `pipelines detect test-suite-continuity` · REST · MCP          |

## 3. Code (`code-`)

| ID                      | Metric            | What it measures                                                                                                                                                                                     | Surface                                                |
| ----------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `code-big-o`            | Big O complexity  | Per-file classification (`O(1)`…`O(n^3+)`), score, `needsHelp`                                                                                                                                       | CLI `big-o` · REST `/code/big-o` · MCP                 |
| `code-summary`          | Code summary      | Pairing insights overview                                                                                                                                                                            | CLI `code summary`                                     |
| `code-churn`            | Code churn        | Commits, lines added/deleted, total churn                                                                                                                                                            | CLI `churn` · REST `/code/code-churn` · MCP            |
| `code-author-churn`     | Churn by author   | Added/deleted/commits per author                                                                                                                                                                     | CLI `churn` (`--authors`)                              |
| `code-coupling`         | File coupling     | Coupling degree and average revisions                                                                                                                                                                | CLI `coupling` · REST · MCP                            |
| `code-layered-coupling` | Layered coupling  | Architectural-layer coupling                                                                                                                                                                         | REST `/code/layered-coupling` · MCP                    |
| `code-entity-churn`     | Entity churn      | Added/deleted/commits per entity                                                                                                                                                                     | CLI `entity-churn` · REST · MCP                        |
| `code-entity-effort`    | Entity effort     | `total-revs` per entity                                                                                                                                                                              | CLI `entity-effort` · REST · MCP                       |
| `code-entity-ownership` | Entity ownership  | Added/deleted per author per entity                                                                                                                                                                  | CLI `entity-ownership` · REST · MCP                    |
| `code-pairing-index`    | Pairing index     | % paired commits, paired commit count, top pairs                                                                                                                                                     | CLI `pairing-index` · REST `/code/pairing-index` · MCP |
| `code-crap`             | CRAP score        | Complexity × coverage risk per file                                                                                                                                                                  | Code evaluation payload                                |
| `code-*-history`        | Historical series | `code-churn-history`, `code-coupling-history`, `code-layered-coupling-history`, `code-entity-churn-history`, `code-entity-effort-history`, `code-entity-ownership-history`                           | REST `/history` routes · MCP                           |
| `code-evaluation`       | Code signals      | `churn_hotspot`, `churn_trend`, `coupling_top`, `coupling_burst`, `ownership_concentration`, `ownership_unknown`, `complexity_hotspot`, `complexity_big_o`, `pairing_index`, `pairing_concentration` | `GET /code/evaluate` · MCP                             |
| `code-test-smells`      | Test smells       | Test smells detected by the configured test-smell provider across test files, with per-type counts and affected tests/files                                                                     | CLI `code detect test-smells` · REST `/code/detect` · MCP |
| `code-one-to-one-test-files` | 1:1 test file mapping | Proportion of production files mapped to exactly one test file (1:1), with production files without or with multiple tests and orphan test files | CLI `code detect one-to-one-test-files` · REST `/code/detect` · MCP |

## 4. Quality / SonarQube (`sq-`)

| ID                          | Metric                 | What it measures                                                                                                                                      | Surface                                        |
| --------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `sq-coverage`               | Coverage               | Line coverage %                                                                                                                                       | `fetch-measures` · REST `/sonarqube/quality`   |
| `sq-maintainability-rating` | Maintainability        | `sqale_rating` (1–5)                                                                                                                                  | measures                                       |
| `sq-reliability-rating`     | Reliability            | Reliability rating                                                                                                                                    | measures                                       |
| `sq-security-rating`        | Security               | Security rating                                                                                                                                       | measures                                       |
| `sq-complexity`             | Complexity             | Total cyclomatic complexity                                                                                                                           | measures                                       |
| `sq-cognitive-complexity`   | Cognitive complexity   | Per-component cognitive complexity                                                                                                                    | component tree                                 |
| `sq-duplication-density`    | Duplication            | `duplicated_lines_density` %                                                                                                                          | measures                                       |
| `sq-ncloc`                  | Size                   | Non-commenting lines of code                                                                                                                          | measures / tree                                |
| `sq-code-smells`            | Code smells            | Code smell count                                                                                                                                      | measures                                       |
| `sq-bugs`                   | Bugs                   | Bug count                                                                                                                                             | measures                                       |
| `sq-component-tree`         | Component tree         | Per-component metric rows                                                                                                                             | `fetch-component-tree` · REST                  |
| `sq-component-tree-history` | Component tree history | Timestamped component tree entries                                                                                                                    | REST `/sonarqube/component-tree/history` · MCP |
| `sq-measurements`           | Raw measurements       | Raw SonarQube measure set                                                                                                                             | REST `/sonarqube/measurements` · MCP           |
| `sq-measurements-history`   | Historical measures    | Time series per metric                                                                                                                                | `fetch-historical-measures` · REST             |
| `sq-evaluation`             | Quality signals        | `reliability_rating`, `security_rating`, `maintainability_rating`, `duplication_density`, `coverage_health`, `complexity_outlier`, `coverage_outlier` | `GET /sonarqube/evaluate` · MCP                |

## 5. Architecture (`arch-`)

| ID                              | Metric                   | What it measures                                                     | Surface                                        |
| ------------------------------- | ------------------------ | -------------------------------------------------------------------- | ---------------------------------------------- |
| `arch-snapshot`                 | Snapshot                 | Persisted architecture snapshot metadata                             | CLI `architecture generate` / `list-snapshots` |
| `arch-summary`                  | Architecture summary     | Snapshot header with per-view node and edge counts                   | `GET /architecture/summary` · MCP              |
| `arch-view`                     | C4 view                  | Context/container/component/code nodes + edges                       | CLI `export` · `GET /architecture/view` · MCP  |
| `arch-container-count`          | Container count          | Number of containers                                                 | evaluation signal                              |
| `arch-dependency-concentration` | Dependency concentration | Edge concentration                                                   | evaluation signal                              |
| `arch-hub-dependency`           | Hub dependency           | Most-depended-on node                                                | evaluation signal                              |
| `arch-orphan-nodes`             | Orphan nodes             | Nodes with no edges                                                  | evaluation signal                              |
| `arch-confidence-health`        | Confidence health        | Average relationship confidence                                      | evaluation signal                              |
| `arch-evaluation`               | Architecture signals     | All of the above                                                     | `GET /architecture/evaluate` · MCP             |

## 6. Issues (`issue-`)

| ID            | Metric        | What it measures                              | Surface                                                       |
| ------------- | ------------- | --------------------------------------------- | ------------------------------------------------------------- |
| `issue-total` | Issue count   | Total issues for a window/status              | REST `GET /api/metrics/issues` · MCP                          |
| `issue-list`  | Issue records | Raw issue rows backing the count              | internal                                                      |
| `issue-bdd-style` | BDD style issues | Share of issues whose text has Given/When/Then clauses | CLI `issues detect bdd-style` · REST · MCP         |
| `issue-author-proportion` | Author proportion | Proportion of tickets created by each author | CLI `issues detect author-proportion` · REST · MCP      |
| `issue-spike-proportion` | Spike proportion | Proportion of tickets whose title is dedicated to a spike | CLI `issues detect spike-proportion` · REST · MCP  |
| `issue-bug-ratio` | Bug ratio | Share of tickets classified as bugs by title or label | CLI `issues detect bug-ratio` · REST · MCP |
| `issue-scope-updates` | Scope updates | Share of tickets updated after creation based on `updatedAt` and `createdAt` | CLI `issues detect scope-updates` · REST · MCP |
| `issue-commit-ticket-linkage` | Commit ticket linkage | Proportion of commits whose message references a ticket | CLI `issues detect commit-ticket-linkage` · REST · MCP |

> Note: `smm issues fetch-comments` is a data-fetch operation, not a metric, and is not in the catalog.
> The source can be Jira, GitHub, or a Jira CSV export (`issues_provider: jira-csv`). The issue detectors
> above provide derived analytics over cached issues (and cached commits for `issue-commit-ticket-linkage`).
> Any issue history metric (lead time, cycle time, WIP) would be net-new and needs a history source that this
> iteration does not fetch.

## 7. Engineering health (namespace `eh`, IDs intentionally unprefixed)

| Existing ID              | Category      | Unit               | Direction        | Target     |
| ------------------------ | ------------- | ------------------ | ---------------- | ---------- |
| `deployment-frequency`   | delivery      | deployments/period | higher is better | ≥ 1        |
| `lead-time`              | delivery      | minutes            | lower is better  | < 1440     |
| `pipeline-duration`      | delivery      | minutes            | lower is better  | < 10       |
| `failure-rate`           | delivery      | %                  | lower is better  | < 15       |
| `complexity`             | quality       | score              | lower is better  | < 1000     |
| `duplication`            | quality       | %                  | lower is better  | < 5        |
| `coverage`               | quality       | %                  | higher is better | ≥ 80       |
| `review-time`            | collaboration | days               | lower is better  | < 1        |
| `review-participation`   | collaboration | reviewers          | higher is better | ≥ 3        |
| `pair-programming`       | collaboration | %                  | higher is better | ≥ 30       |
| `knowledge-distribution` | collaboration | %                  | higher is better | ≥ 60       |
| `coupling`               | architecture  | degree             | lower is better  | < 10       |
| `ownership`              | architecture  | %                  | lower is better  | < 40       |
| `components`             | architecture  | components         | neutral          | trend only |

---

## Collisions worth fixing while adding IDs

| Name               | Meaning A                                       | Meaning B                                                        |
| ------------------ | ----------------------------------------------- | ---------------------------------------------------------------- |
| `coupling`         | EH architecture (avg coupling degree, CodeMaat) | `code-coupling` (file coupling pairs)                            |
| `coverage`         | EH quality (SonarQube %)                        | `sq-coverage` (raw measure) — same source, different aggregation |
| `complexity`       | EH quality (SonarQube total)                    | `sq-complexity`, `code-big-o` (per-file)                         |
| `lead-time`        | EH delivery                                     | `pl-lead-time` (same computation, different exposure)            |
| `pair-programming` | EH collaboration                                | `code-pairing-index` (same pairing service)                      |

**Totals:** 86 metric types across 7 namespaces. All 86 have stable IDs in the code catalog today.

## Implementation notes

1. `packages/core/src/domain/metrics/metric-catalog.ts` holds the metadata — including `computation.evidence`,
   `computation.formula`, and `computation.notation` — and derives `CatalogMetricId`.
2. `metric-implementations.ts` maps each ID to a service/method pair. `Record<CatalogMetricId, ...>` plus a
   type-level key equality assertion make a missing or orphan binding a compile error.
3. The 14 engineering-health IDs stay unprefixed; the catalog marks their namespace as `eh`.
4. Tests cover kebab-case IDs, namespace prefixes, public/internal surface rules, required fields, and
   catalog/implementation key equality.
5. Implemented: `smm metrics list`, `GET /metrics`, MCP `smm_list_metrics`, and CLI/REST/MCP surface-coverage
   tests. The webapp reads the catalog from `GET /metrics`; the references page and card tooltips share it.
6. Targets and sources live in `metric-references.ts`, keyed by `CatalogMetricId`, so sources cannot
   reference an unknown metric id. Targets labelled SMM convention or SMM heuristic are project defaults rather than
   published benchmarks. Computation evidence/formula live in the catalog entry itself.

## Resolved decisions

1. **Granularity** — one ID per queryable metric family, not per output field. Method, period, and scope are
   parameters and never part of the ID.
2. **Existing EH IDs** — keep them unprefixed (`coverage`, `coupling`). Namespace metadata disambiguates them
   from `sq-coverage` and `code-coupling`, so no migration is needed.
3. **Computation metadata** — `evidence`, `formula`, and `notation` are required catalog fields, not docs-only
   prose. They describe the computation at the metric-family level; parameters such as method, period, and
   scope remain inputs and are not repeated per entry.
