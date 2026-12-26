---
outline: deep
---

# Pipelines

<!--@include: ../parts/supported-by-all.md{,2}-->

The pipelines section is at the core of any CI/CD system. It provides a high-level overview of the pipelines that have
been executed, their statuses, and key metrics related to their performance at a glance. It focuses on first, a quick
statuses run for the pipelines, and second, on the time it takes to run them.

The dashboard tab currently includes:

- Total runs summary.
- Pipeline Runs Duration with Min-Max Range, Job Breakdown, and Runs by Day tabs.
- Jobs Average Time with By Job and By Day tabs.
- Job Reruns with a reruns-by-day chart and jobs summary table.
- Jobs by Status.
- Job Steps Analysis when exactly one job is selected.

Several tables link to provider pages such as workflow runs, job runs, and workflow metrics when the configured provider
supports those URLs.

## Fetch pipelines

Date-only values passed to pipeline commands are interpreted with the selected project's configured `timezone` from
`smm_config.json`. If the project does not set `timezone`, SMM uses the project-specific `SMM_TIMEZONE` environment
variable, then `UTC`.

```bash
smm pipelines fetch
```

| Option       | Description                                                                          | Example                   |
|--------------|--------------------------------------------------------------------------------------|---------------------------|
| Start date   | Fetches workflows created after a date.                                              | `--start-date=2025-01-01` |
| End date     | Fetches workflows created before a date.                                             | `--end-date=2025-12-31`   |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs for available fields.    | `--raw-filters=status=success,branch=main` |
| Step         | Defines the pace in which data is fetched. Helps mitigate API rate limits.           | `--by-day`                |
| Force        | Force re-fetch pipelines even if already cached.                                     | `--force`                 |
| Update       | Incrementally update pipelines — fetch only newer items and merge with existing cache. | `--update`              |

Example with an explicit timezone from the environment:

```bash
YOUR_ORG_FRONTEND_APP_SMM_TIMEZONE=Europe/Madrid smm --project your-org/frontend-app pipelines fetch --start-date=2025-01-01 --end-date=2025-12-31
```

## Fetch Jobs

Pipeline jobs are the individual CI steps that make up a pipeline run. Fetch them after pipelines so the
job data is linked to the runs already stored.

```bash
smm pipelines fetch-jobs
```

| Option          | Description                                                           | Example                          |
|-----------------|-----------------------------------------------------------------------|----------------------------------|
| Start date      | Filter pipelines created on or after this date for job extraction.    | `--run-start-date=2025-01-01`    |
| End date        | Filter pipelines created on or before this date for job extraction.   | `--run-end-date=2025-12-31`      |
| Raw Filters     | Provider-specific filters for the pipeline runs the jobs belong to.   | `--raw-filters=branch=main`      |
| By Day          | Fetch jobs day by day to mitigate provider rate limits.               | `--by-day`                       |
| Force           | Force re-fetch jobs even if already cached.                           | `--force`                        |
| Update          | Incrementally fetch only newer jobs and merge with existing cache.    | `--update`                       |

```bash
smm pipelines fetch-jobs --run-start-date 2025-01-01 --run-end-date 2025-06-30 --by-day
```

## Outliers and weekend filtering

Pipeline duration metrics can be skewed by unusually slow runs, retries, provider incidents, or weekend-only activity.
CLI commands that compute averages expose two cleaning options:

```bash
--weekends include|exclude|weekends_only
--outlier-mode include|flag|exclude
```

`--weekends` controls the sample set before averages are calculated. Use `include` to keep all samples, `exclude` to use
weekday samples only, or `weekends_only` to inspect weekend executions separately.

`--outlier-mode` controls detected outliers. Use `include` to keep all samples without reporting outliers, `flag` to keep
all samples and print outliers, or `exclude` to remove outliers before computing the average. Outliers are detected with
the interquartile range rule: values outside `Q1 - 1.5 * IQR` and `Q3 + 1.5 * IQR` are flagged. Weekend filtering runs
before outlier detection.

These options are available on `smm pipelines summary`, `smm pipelines runs-duration`, `smm pipelines jobs-summary`,
`smm pipelines jobs-time-execution`, `smm pipelines jobs-steps-time`, `smm pipelines jobs-by-status`, and
`smm pipelines lead-time`.

## Matrix jobs (parallel legs)

Providers such as GitHub Actions fan a matrix job out into several parallel legs and append a parenthesized index to
each leg's name, for example `test (1)`, `test (2)`, `test (3)`. Because these legs run concurrently, they all occupy
the same window of wall-clock time — running them in parallel does not multiply the elapsed time.

To reflect this reality, SMM collapses all parallel matrix legs onto their base name before computing job metrics.
**The base name is the only name you will see** — the individual `test (1)`, `test (2)`, `test (3)` leg names never
appear in the results. Instead, they are all aggregated and shown as a single row named `test`.

This applies to every job-based calculation: Jobs Average Time, Jobs Average Time by Day, Jobs Summary, Jobs
Duration by Workflow, and the deployment-frequency target matching. Only the trailing numeric index is stripped, so
meaningful parentheses earlier in the name are preserved — for instance `deploy (prod) (1)` is normalized to
`deploy (prod)` and shown as `deploy (prod)`, not as `deploy`.

As a result:

- Three parallel `test (N)` legs are reported as a single `test` job with `total_runs = 3`.
- Their average duration is the mean of each leg's own duration (for example `5 min`), **not** the sum of their
  durations.
- A deployment-frequency target named `deploy` matches `deploy`, `deploy (1)`, `deploy (2)`, etc.

Run-level duration is computed from the earliest job start and the latest job completion across the whole run, so it is
already parallel-aware and is unaffected by this normalization.

## Pipeline by Status

:::tabs key:cli
== Dashboard

![Pipelines and statuses](/dashboard/pipelines/pipelines_run.png)

== CLI

```bash
smm pipelines by-status
```

| Option       | Description                                                                       | Example |
|--------------|-----------------------------------------------------------------------------------|---------|
| Start date   | Filter by created after this date.                                                | `--start-date=2025-01-01`     |
| End date     | Filter by created before this date.                                               | `--end-date=2025-12-31`     |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs for available fields. | `--raw-filters=status=completed,conclusion=success` |
| Output       | Output format (text or json).                                                     | `--output=json`             |
| Filter       | Apply a saved filter.                                                             | `--filter=my-filter`        |

:::






## Pipeline Runs by Time

Computes the number of pipeline runs over time and returns a time series plot showing how many pipeline executions
were triggered in the given time frame. Aggregated by week or month.

:::tabs key:cli
== Dashboard

Available as the Pipeline Runs by Day card in the Pipeline Runs Duration section of the Pipelines tab.

== CLI

```bash
smm pipelines runs-by
```

| Option      | Description                                                                       | Example                  |
|-------------|-----------------------------------------------------------------------------------|--------------------------|
| Start date  | Filter by created after this date.                                                | `--start-date=2025-01-01`|
| End date    | Filter by created before this date.                                               | `--end-date=2025-12-31`  |
| Period      | Aggregation period (`day`, `week`, or `month`).                                   | `--period=month`         |
| Raw Filters | Provider-specific raw filters. See your provider's API docs for available fields. | `--raw-filters=status=completed` |
| Output      | Output format (`text` or `json`).                                                 | `--output=json`          |
| Filter      | Apply a saved filter.                                                             | `--filter=my-filter`     |

```bash
smm pipelines runs-by --start-date 2025-01-01 --end-date 2025-06-30 --period month
```

:::






## Pipeline Runs Duration

Computes the duration of each pipeline run over time and returns a time series plot showing how long each pipeline
execution took to complete in minutes. The time taken is calculated based on the sum of all individual jobs executed in the
pipeline, excluding skipped jobs.

:::tabs key:cli
== Dashboard

![Time it takes to run pipeline](/dashboard/pipelines/runs_in_minutes.png)

== CLI

```bash
smm pipelines runs-duration
```

| Option       | Description                                                                                                                  | Example <div style="width:200px"></div> |
|--------------|------------------------------------------------------------------------------------------------------------------------------|--------------------------|
| Start date   | Filter by created after this date.                                                                                           | `--start-date=2025-01-01`     |
| End date     | Filter by created before this date.                                                                                          | `--end-date=2025-12-31`     |
| Workflow     | Filter by workflow name.                                                                                                      | `--workflow="ci.yml"`     |
| Method       | Statistical method for computing durations: average, median, p75, p90, p95, min, max (default: average).                      | `--method=median` |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs for available fields (GitHub, GitLab, etc.). | `--raw-filters=status=completed,conclusion=success`     |
| Output       | Output format (`text` or `json`).                                                                                             | `--output=json`     |
| Weekends     | Include, exclude, or isolate weekend samples.                                                                                | `--weekends=exclude` |
| Outlier mode | Include, flag, or exclude detected outliers.                                                                                 | `--outlier-mode=flag` |
| Filter       | Apply a saved filter.                                                                                                         | `--filter=my-filter` |

### Examples - Runs duration

Computes the average duration of pipeline runs between August 17, 2025, and November 17, 2025, filtering by workflow name:

```bash
smm pipelines runs-duration \
  --start-date 2025-08-17 \
  --end-date 2025-11-17 \
  --workflow="ci.yml"
```

Uses the median method to compute durations:

```bash
smm pipelines runs-duration \
  --start-date 2025-08-17 \
  --end-date 2025-11-17 \
  --workflow="ci.yml" \
  --method=median
```

:::


## Pipeline Summary

Summary of pipelines executed showing total runs, statuses, first and last run available from the data.

:::tabs key:cli
== Dashboard

Available in the Insights tab as the Pipeline Runs summary card and in the Pipelines tab as the Total runs summary.

== CLI

```bash
smm pipelines summary
```

| Option        | Description                                                           | Example <div style="width:200px"></div> |
|---------------|-----------------------------------------------------------------------|--------------------------|
| Start date    | Filter by created after this date.                                    | `--start-date=2025-01-01`     |
| End date      | Filter by created before this date.                                   | `--end-date=2025-12-31`     |
| Limit         | Maximum number of workflows to list (default: 10).                    | `--max-workflows=5`     |
| Raw Filters   | Provider-specific raw filters. See your provider's API docs.          | `--raw-filters=status=completed`     |
| Output format | Output format (`text` or `json`).                                     | `--output=json`     |
| Weekends      | Include, exclude, or isolate weekend samples.                         | `--weekends=exclude` |
| Outlier mode  | Include, flag, or exclude detected outliers.                          | `--outlier-mode=flag` |
| Filter        | Apply a saved filter.                                                 | `--filter=my-filter`     |

:::


## Jobs Execution Time

Jobs are the building blocks of any pipeline. They represent individual tasks or steps that need to be executed as
part of the overall pipeline process. This command associates the jobs wih their corresponding pipeline execution.

In the dashboard, the Jobs Average Time card can be viewed by job or by day.

:::tabs key:cli
== Dashboard

![Jobs averaged out by run duration](/dashboard/pipelines/jobs_duration.png)

== CLI

```bash
smm pipelines jobs-time-execution
```

| Option       | Description                                                                           | Example <div style="width:200px"></div>     |
|--------------|---------------------------------------------------------------------------------------|---------------------------------------------|
| Start date   | Filter by created after this date.                                                    | `--start-date=2025-01-01`                   |
| End date     | Filter by created before this date.                                                   | `--end-date=2025-12-31`                     |
| Job name     | Optional job name to filter jobs.                                                      | `--job=test`                                |
| Method       | Statistical method: average, median, p75, p90, p95, min, max (default: average).      | `--method=median` |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs.                           | `--raw-filters=conclusion=success`          |
| Output       | Output format (`text` or `json`).                                                      | `--output=json`                             |
| Weekends     | Include, exclude, or isolate weekend samples.                                          | `--weekends=exclude` |
| Outlier mode | Include, flag, or exclude detected outliers.                                           | `--outlier-mode=flag` |
| Filter       | Apply a saved filter.                                                                  | `--filter=my-filter`                        |

### Examples - Shows jobs based on their execution time

List the average time it takes for the jobs to run from start to finish:

```bash
smm pipelines jobs-time-execution \
  --start-date 2025-01-01 \
  --end-date 2025-06-30
```


:::




## Jobs by Status

:::tabs key:cli
== Dashboard

Available as the Jobs by Status card in the Pipelines tab.

== CLI

```bash
smm pipelines jobs-by-status
```

| Option       | Description                                                                                                                  | Example <div style="width:200px"></div>             |
|--------------|------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------|
| Start date   | Filter by created after this date.                                                                                           | `--start-date=2025-01-01`                           |
| End date     | Filter by created before this date.                                                                                          | `--end-date=2025-12-31`                             |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs for available fields. | `--raw-filters=status=completed,conclusion=success` |
| Output       | Output format (`text` or `json`).                                                                                             | `--output=json`                                     |
| Weekends     | Include, exclude, or isolate weekend samples.                                                                                 | `--weekends=exclude` |
| Outlier mode | Include, flag, or exclude detected outliers.                                                                                  | `--outlier-mode=flag` |
| Filter       | Apply a saved filter.                                                                                                         | `--filter=my-filter`                                |


### Examples - Filter jobs by status

Computes jobs that belong to pipelines completed between August 17, 2025, and November 17, 2025 and have been
successfully completed:

```bash
smm pipelines jobs-by-status \
  --start-date 2025-08-17 \
  --end-date 2025-11-17 \
  --raw-filters=status=completed,conclusion=success
```

:::

## Jobs Summary

:::tabs key:cli
== Dashboard

Available in the Job Reruns card as the Jobs Summary table. It includes total runs, average duration, success/failure
counts, success/failure rates, and rerun count.

== CLI

```bash
smm pipelines jobs-summary
```

| Option       | Description                                                         | Example <div style="width:200px"></div> |
|--------------|---------------------------------------------------------------------|--------------------------|
| Start date   | Filter by created after this date.                                  | `--start-date=2025-01-01`     |
| End date     | Filter by created before this date.                                 | `--end-date=2025-12-31`     |
| Limit        | Maximum number of jobs to list (default: 20).                       | `--max-jobs=10`     |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs.        | `--raw-filters=conclusion=success`     |
| Output       | Output format (`text` or `json`).                                    | `--output=json`     |
| Weekends     | Include, exclude, or isolate weekend samples.                        | `--weekends=exclude` |
| Outlier mode | Include, flag, or exclude detected outliers.                         | `--outlier-mode=flag` |
| Filter       | Apply a saved filter.                                                | `--filter=my-filter`     |

:::

## Job Steps Analysis

When exactly one job is selected in the dashboard filters, the Pipelines tab shows step-level analysis for that job. The
card includes:

- Average step duration by day.
- Overall time proportion by step.
- A sortable table of steps, average duration, and count.


:::tabs key:cli
== Dashboard

Available when job is selected in the filters.

== CLI

The CLI provides the same data via `smm pipelines jobs-steps-time`, which filters to a specific job:

```bash
smm pipelines jobs-steps-time --method average --job=build
```

| Option       | Description                                                                       | Example <div style="width:200px"></div>     |
|--------------|-----------------------------------------------------------------------------------|---------------------------------------------|
| Start date   | Filter by created after this date.                                                | `--start-date=2025-01-01`                   |
| End date     | Filter by created before this date.                                               | `--end-date=2025-12-31`                     |
| Job name     | Filter by job name.                                                               | `--job=build`                               |
| Method       | Statistical method: average, median, p75, p90, p95, min, max (default: average).  | `--method=median` |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs.                       | `--raw-filters=conclusion=success`          |
| Output       | Output format (`text` or `json`).                                                 | `--output=json`                             |
| Weekends     | Include, exclude, or isolate weekend samples.                                      | `--weekends=exclude` |
| Outlier mode | Include, flag, or exclude detected outliers.                                       | `--outlier-mode=flag` |
| Filter       | Apply a saved filter.                                                              | `--filter=my-filter`                        |

:::



## Detectors

Pipelines also expose read-only **detectors** that classify the test suite from the cached pipeline history. They read
the `test_targets` configured in `smm_config.json` — the same `{ "pipeline", "job" }` shape as
`deployment_frequency_targets`, plus an optional `kind` from `unit`, `integration`, `e2e`, `acceptance`,
`functional`, `component`, `contract`, `regression`, `smoke`, `performance`, or `accessibility` — to know which jobs
are the test suite. See [Configuration](./configuration.md) for how to set `test_targets`.

```json
{
  "test_targets": [{ "pipeline": ".github/workflows/ci.yml", "job": "test", "kind": "unit" }]
}
```

When `kind` is set, the detectors show it as `kind (job)` (for example `unit (test)`) in their output.

Each detector shares the `--start-date`, `--end-date`, and `--event` filters and the `--output text|json` option.
Use `--event` with a comma-separated list of provider events (for example `--event=push,pull_request`) to assess only
runs triggered by those events, such as evaluating the test suite on push and pull request runs. When a detector
needs a minimum number of observations, it is configurable with `--min-runs`.

The dashboard's **Event** filter is applied to the detector cards too, so selecting `push` and `pull_request` narrows
the flaky-test, test-failure-rate, and test-suite-duration cards to those runs.

### Flaky tests

Flags a test step that passed in some runs and failed in others, which usually points at a flaky assertion or an
environment-dependent test. It also flags a **rerun flake**: a step that failed and then passed on a rerun of the
same commit (GitHub reruns keep the same run id and commit; SMM fetches jobs from all attempts to compare them).

:::tabs key:cli
== Dashboard

The **Flaky Test Detection** card in the Pipelines tab shows the assessed steps, the flaky share, and the list of
flaky steps with their run counts.

== CLI

```bash
smm pipelines detect flaky-tests --start-date 2026-01-01 --end-date 2026-01-31
```

| Option      | Description                                                | Example                  |
|-------------|------------------------------------------------------------|--------------------------|
| Start date  | Only runs created after this date.                         | `--start-date=2026-01-01`|
| End date    | Only runs created before this date.                        | `--end-date=2026-01-31`  |
| Event       | Only runs triggered by these comma-separated events.       | `--event=push,pull_request` |
| Min runs    | Minimum runs a step must appear in to be assessed (default: 2). | `--min-runs=3`        |
| Output      | Output format (`text` or `json`).                          | `--output=json`          |

:::

### Test failure rate

Shows the failure rate of test steps, flagging steps whose failures-to-runs ratio meets a threshold.

:::tabs key:cli
== Dashboard

The **Test Failure Rate** card in the Pipelines tab shows the assessed steps, the overall failure rate, and the
failing steps with their failure rate and run counts.

== CLI

```bash
smm pipelines detect test-failure-rate --start-date 2026-01-01 --end-date 2026-01-31 --min-failure-rate 0.1
```

| Option           | Description                                                   | Example                 |
|------------------|---------------------------------------------------------------|-------------------------|
| Start date       | Only runs created after this date.                            | `--start-date=2026-01-01` |
| End date         | Only runs created before this date.                           | `--end-date=2026-01-31`   |
| Event            | Only runs triggered by these comma-separated events.          | `--event=push,pull_request` |
| Min runs         | Minimum runs a step must appear in to be assessed (default: 2). | `--min-runs=3`         |
| Min failure rate | Failure-rate threshold, from 0 to 1 (default: 0).             | `--min-failure-rate=0.1`  |
| Output           | Output format (`text` or `json`).                             | `--output=json`           |

:::

### Test suite duration

Measures how long the configured test-suite jobs take to run, so you can track the suite's execution cost over time.

:::tabs key:cli
== Dashboard

The **Test Suite Duration** card in the Pipelines tab shows each configured suite with its average, median, min, max,
and latest run time.

== CLI

```bash
smm pipelines detect test-suite-duration --start-date 2026-01-01 --end-date 2026-01-31
```

| Option     | Description                                                   | Example                 |
|------------|---------------------------------------------------------------|-------------------------|
| Start date | Only runs created after this date.                            | `--start-date=2026-01-01` |
| End date   | Only runs created before this date.                           | `--end-date=2026-01-31`   |
| Event      | Only runs triggered by these comma-separated events.          | `--event=push,pull_request` |
| Min runs   | Minimum runs a suite must appear in to be measured (default: 1). | `--min-runs=2`         |
| Output     | Output format (`text` or `json`).                             | `--output=json`           |

:::

### Test suite continuity

Shows whether the configured `test_targets` jobs actually run in every matching CI/CD pipeline run, using `test_targets`
from `smm_config.json` as a proxy for continuous test execution. A target is continuous when its job appears in at
least `min-coverage` of the matching workflow runs in the selected window (default `1` means every run). Targets with
no matching workflow runs in the window are reported as non-continuous and counted separately.

:::tabs key:cli
== Dashboard

The **Test Suite Continuity** card in the Pipelines tab shows configured targets, continuous targets, continuity share,
targets without runs, the minimum coverage threshold, and per-target run coverage.

== CLI

```bash
smm pipelines detect test-suite-continuity --start-date 2026-01-01 --end-date 2026-01-31
```

| Option       | Description                                                   | Example                 |
|--------------|---------------------------------------------------------------|-------------------------|
| Start date   | Only runs created after this date.                            | `--start-date=2026-01-01` |
| End date     | Only runs created before this date.                           | `--end-date=2026-01-31`   |
| Event        | Only runs triggered by these comma-separated events.          | `--event=push,pull_request` |
| Min coverage | Minimum run coverage (0 to 1) for a target to be continuous (default: 1). | `--min-coverage=0.8` |
| Output       | Output format (`text` or `json`).                             | `--output=json`           |

:::

The REST API uses `GET /pipelines/detect?detector=test-suite-continuity` with `start_date`, `end_date`, `timezone`,
`event`, and `min_coverage`; MCP uses `smm_detect_pipelines` with `detector: "test-suite-continuity"` and the same
filters. Use the event filter to scope continuity to the relevant CI triggers (for example `push,pull_request`).

### Integration test executions

Counts executions of dedicated integration test jobs. The detector reads `test_targets` entries whose `kind` is
`integration`, matches their `pipeline` path against cached workflow runs in the selected window, and counts every
matching job record with the target `job` name. A target is reported as used when it has at least one execution;
matching runs without the job and targets with no matching runs are reported separately.

:::tabs key:cli
== Dashboard

Not available in the Pipelines dashboard yet; run the detector from the CLI, REST API, or MCP server.

== CLI

```bash
smm pipelines detect integration-test-executions --start-date 2026-01-01 --end-date 2026-01-31
```

| Option       | Description                                                   | Example                 |
|--------------|---------------------------------------------------------------|-------------------------|
| Start date   | Only runs created after this date.                            | `--start-date=2026-01-01` |
| End date     | Only runs created before this date.                           | `--end-date=2026-01-31`   |
| Event        | Only runs triggered by these comma-separated events.          | `--event=push,pull_request` |
| Output       | Output format (`text` or `json`).                             | `--output=json`           |

:::

The REST API uses `GET /pipelines/detect?detector=integration-test-executions` with `start_date`, `end_date`,
`timezone`, and `event`; MCP uses `smm_detect_pipelines` with `detector: "integration-test-executions"` and the same
filters. The report lists each integration target with `runs`, `executions`, and `hasExecutions`, and the summary
reports `configuredIntegrationTargets`, `targetsWithExecutions`, `targetsWithoutExecutions`, `totalExecutions`, and
`totalRuns`.

## Deployment Frequency

Calculates deployment frequency, a key DORA metric that measures how often code is successfully deployed to production.
Requires deployment frequency targets to be configured in `smm_config.json`. See [Configuration](./configuration.md#deployment-frequency-targets) for setup details.

:::tabs key:cli
== Dashboard

Available in the Insights tab as the Deployment Frequency DORA card.

== CLI

```bash
smm pipelines deployment-frequency
```

| Option      | Description                                                                       | Example <div style="width:200px"></div> |
|-------------|-----------------------------------------------------------------------------------|--------------------------|
| Start date  | Filter by created after this date.                                                | `--start-date=2025-01-01`     |
| End date    | Filter by created before this date.                                               | `--end-date=2025-12-31`     |
| Period      | Aggregation period (`day`, `week`, or `month`). Default: `week`.                  | `--period=month`     |
| Raw Filters | Provider-specific raw filters. See your provider's API docs.                       | `--raw-filters=status=completed`     |
| Output      | Output format (`text` or `json`).                                                  | `--output=json`     |
| Filter      | Apply a saved filter.                                                              | `--filter=my-filter`     |

### Examples - Deployment frequency

Compute deployment frequency for a weekly period:

```bash
smm pipelines deployment-frequency \
  --start-date 2025-01-01 \
  --end-date 2025-06-30 \
  --period week
```

:::

## Lead Time for Changes

Calculates lead time for changes, a DORA metric that measures the time from code commit to code successfully running in
production.

:::tabs key:cli
== Dashboard

Available in the Insights tab as the Lead Time DORA card.

== CLI

```bash
smm pipelines lead-time
```

| Option       | Description                                                         | Example <div style="width:200px"></div> |
|--------------|---------------------------------------------------------------------|--------------------------|
| Start date   | Filter by created after this date.                                  | `--start-date=2025-01-01`     |
| End date     | Filter by created before this date.                                 | `--end-date=2025-12-31`     |
| Pipeline     | Limit to a single deployment target pipeline.                       | `--pipeline=.github/workflows/deploy.yml` |
| Job          | Limit to a single deployment target job.                            | `--job=deploy`     |
| Raw Filters  | Provider-specific raw filters. See your provider's API docs.        | `--raw-filters=status=completed`     |
| Output       | Output format (`text` or `json`).                                    | `--output=json`     |
| Weekends     | Include, exclude, or isolate weekend samples.                        | `--weekends=exclude` |
| Outlier mode | Include, flag, or exclude detected outliers.                         | `--outlier-mode=flag` |
| Filter       | Apply a saved filter.                                                | `--filter=my-filter`     |

### Examples - Lead time

Calculate the lead time for changes in the last quarter:

```bash
smm pipelines lead-time \
  --start-date 2025-01-01 \
  --end-date 2025-03-31 \
  --weekends=exclude
```

:::

