---
outline: deep
---

# Source code

<!--@include: ../parts/supported-by-all.md-->

The Code Metrics Dashboard provides a comprehensive overview of your project's source code
health and evolution. Designed for software developers and team leads, this section offers
actionable insights into code quality, complexity, and change patterns. By visualizing key
metrics, the dashboard helps you identify areas for refactoring, monitor technical debt,
and track the impact of development practices over time.

The Source Code dashboard tab includes:

- Big O Classification.
- Code Churn Over Time.
- Top pairings and latest paired commits.
- Entity Churn.
- Entity Effort chart and treemap.
- Ownership by author, file, and entity.
- Code Coupling.
- Test Smells.
- 1:1 Test File Mapping.

## Fetching data

Fetching the data before operating it is the first step to get started with metrics. Code metrics are extracted from
the local git repository using [Codemaat](../codemaat.md) — the repository must be cloned locally for the analysis to work.

Date-only values passed to `--start-date` and `--end-date` are interpreted with the selected project's configured
`timezone` from `smm_config.json`. If the project does not set `timezone`, SMM uses the project-specific `SMM_TIMEZONE`
environment variable, then `UTC`.

```bash
smm code codemaat-fetch --start-date 2025-01-01 --end-date 2025-12-31
```

| Option            | Description                                                                  | Example                          |
|-------------------|------------------------------------------------------------------------------|----------------------------------|
| Start date        | Start date for git history extraction (required).                            | `--start-date=2025-01-01`        |
| End date          | End date for git history extraction (required).                              | `--end-date=2025-12-31`          |
| Subfolder         | Subfolder within the repository to analyze.                                  | `--subfolder=src`                |
| Group depth       | Directory depth used to auto-generate CodeMaat grouping layers.              | `--group-depth=2`                |
| Min revs          | Minimum number of revisions to include in a coupling analysis (default: 5).  | `--min-revs=10`                  |
| Min shared revs   | Minimum number of shared revisions for coupling analysis (default: 5).       | `--min-shared-revs=10`           |
| Min coupling      | Minimum coupling threshold in percentage (default: 30).                      | `--min-coupling=50`              |
| Force             | Force regeneration of CodeMaat CSV files, bypassing the cache.               | `--force`                        |
| Output            | Output format for the fetch result (`text` or `json`).                       | `--output=json`                  |

### Examples - Fetch code metrics

Fetching git history for a specific subfolder over the last 6 months:

```bash
smm code codemaat-fetch --start-date 2025-01-01 --end-date 2025-06-30 --subfolder=src
```

Setting coupling thresholds for a more focused analysis:

```bash
smm code codemaat-fetch --start-date 2025-01-01 --end-date 2025-06-30 --min-coupling=50 --min-revs=10
```

Using a temporary timezone for CLI execution:

```bash
YOUR_ORG_FRONTEND_APP_SMM_TIMEZONE=Europe/Madrid smm --project your-org/frontend-app code codemaat-fetch --start-date=2025-01-01 --end-date=2025-06-30
```

Forcing a fresh fetch and outputting the result as JSON:

```bash
smm code codemaat-fetch --start-date 2025-01-01 --end-date 2025-06-30 --force --output=json
```

## Fetch commits

The `fetch-commits` command extracts commits from the local git repository for change set analysis. Unlike
`codemaat-fetch`, this command focuses on raw commit data rather than CodeMaat-processed metrics.

Date-only values passed to `--start-date` and `--end-date` are interpreted with the selected project's configured
`timezone` from `smm_config.json`. If the project does not set `timezone`, SMM uses the project-specific `SMM_TIMEZONE`
environment variable, then `UTC`.

```bash
smm code fetch-commits --start-date 2025-01-01 --end-date 2025-06-30
```

| Option     | Description                                                                          | Example                          |
|------------|--------------------------------------------------------------------------------------|----------------------------------|
| Start date | Start date for commit extraction.                                                    | `--start-date=2025-01-01`        |
| End date   | End date for commit extraction.                                                      | `--end-date=2025-06-30`          |
| Authors    | Comma-separated list of authors to filter.                                           | `--authors="Alice,Bob"`          |
| Force      | Force refetch commits from git, bypassing the cache.                                 | `--force`                        |
| Buffer     | Max buffer size in MB for git output (default: 100).                                 | `--buffer=200`                   |
| Output     | Output format for the result (`text` or `json`).                                     | `--output=json`                  |

### Examples - Fetch commits

Fetch commits filtered by author:

```bash
smm code fetch-commits --start-date 2025-01-01 --end-date 2025-06-30 --authors="Alice,Bob"
```

Force a fresh fetch and output as JSON:

```bash
smm code fetch-commits --start-date 2025-01-01 --end-date 2025-06-30 --force --output=json
```

Increase the buffer size for repositories with large commit histories:

```bash
smm code fetch-commits --start-date 2025-01-01 --end-date 2025-12-31 --buffer=500
```

## Code churn

A stacked bar chart showing the total number of lines added (blue) and deleted (red) across
the entire repository on a given date.


:::tabs key:cli
== Dashboard

![Source code](/dashboard/code/code-churn.png)


== CLI

```bash
smm code churn
```

:::

### Type of Chart

Stacked bar chart showing lines added (blue) and deleted (red) per day.

### Insight Provided

Reveals the rhythm of development activity, highlighting periods of intense work, refactoring, or inactivity. It helps
you spot major events and understand the overall pace of your team's coding efforts.

### Example Usage

Use this chart to identify when large features were merged, when refactoring happened, or to monitor the impact of
sprints. For example, a spike in both additions and deletions may indicate a major refactor.

### How It Computes and Filters

Aggregates commit data by day, counting lines added and deleted. You can filter by date range and interact with the chart
to see which commits contributed to the churn on a specific day.










## Entity Churn

Entity churn reveals which files in your project are changed most often. This chart helps you pinpoint hotspots—files
that may need refactoring, more tests, or architectural review. With powerful filtering options, you can exclude generated
files or focus on the top N most frequently changed files. This makes it easy to find areas of your codebase that require
attention and improvement.

:::tabs key:cli
== Dashboard

![Source code](/dashboard/code/entity-churn.png "A bar chart that breaks down the total code churn by individual file (entity), showing the top N most frequently changed files")

== CLI

```bash
smm code entity-churn
```

:::


### Type of Chart

Bar chart showing code churn by file, focusing on the top N most frequently changed files.

### Insight Provided

Pinpoints hotspots in your codebase—files that are changed most often. This helps you identify candidates for refactoring,
more tests, or architectural review.

### Example Usage

Use this chart to find files that are frequently modified, which may need attention. For example, if a configuration
file is always changing, it might be a source of bugs or instability.

### How It Computes and Filters

Counts lines added and deleted per file, then ranks files by total churn. Filtering options let you exclude generated
files, vendor directories, or focus on the top N entries for meaningful insights.










## Entity Effort

The entity effort chart shows how much work has gone into each file, measured by the number of commits. This visualization
helps you understand which files are under constant development and which are more stable. Use this chart to identify
files that may be over-engineered, need simplification, or are critical to your project’s success. The treemap format
makes it easy to see the distribution of effort at a glance.

:::tabs key:cli
== Dashboard

![Source code](/dashboard/code/entity-effort.png "A treemap where the size of each rectangle represents the total number of revisions (commits) for a given file.")

== CLI

```bash
smm code entity-effort
```

:::


### Type of Chart

Treemap where each rectangle's size represents the number of commits for a file.

### Insight Provided

Shows which files require the most effort and attention, helping you spot files under constant development or those that
are more stable.

### Example Usage

Use this chart to identify files that are frequently updated, which may be critical or over-engineered. For example, a
README.md with many revisions may indicate evolving documentation needs.

### How It Computes and Filters

Counts the number of commits per file and visualizes the distribution. You can filter by file type or directory to
focus on specific areas of your codebase.











## Entity Ownership

Entity ownership highlights who has contributed to each file, showing the breakdown of changes by author. This chart is
invaluable for understanding code expertise and team collaboration. It helps you quickly find out who to ask for help or
a review on specific files, and supports onboarding by making team knowledge visible. The chart is interactive, allowing
you to explore contributions and filter by author or file.

:::tabs key:cli
== Dashboard

![Source code](/dashboard/code/entity-ownership.png "A stacked bar chart showing the breakdown of lines changed for each file, attributed to each author.")


== CLI


```bash
smm code entity-ownership
```

:::


### Type of Chart

Stacked bar chart and tabbed views showing ownership by author, by file, and by entity.

### Insight Provided

Highlights code ownership and expertise, making it easy to see who contributed most to each file. This supports
collaboration and onboarding by showing who to ask for help or reviews.

### Example Usage

Use this chart to identify the main contributors to critical files, or to balance code ownership across the team. For example,
if one author owns most of a security module, ensure others are familiar with it too.

### How It Computes and Filters

Aggregates lines added and deleted per file, attributing changes to each author. You can filter by author, file,
or date range, and interact with the chart to explore contributions in detail.








## Coupling

Analyzes the coupling between entities in the repository.

:::tabs key:cli
== Dashboard

![Source code coupling](/dashboard/code/code-coupling.png "Source code coupling chart showing relationships between files based on co-changes in commits.")

== CLI

```bash
smm code coupling
```

:::

## Pairing

Pairing metrics reveal collaborative patterns in your codebase by detecting co-authored commits.

:::tabs key:cli
== Dashboard

The dashboard shows pairing data in two cards:

- **Who Paired The Most With Whom**: top author/co-author pairs by paired commit count.
- **Latest 20 Paired Commits**: recent commits with co-authors, linked to the commit in the configured provider.

The Insights tab also shows the Pairing Index summary.

== CLI

The `smm code summary` command shows top pairings and latest paired commits:

```bash
smm code summary
```

The `smm code pairing-index` command calculates the pairing index percentage:

```bash
smm code pairing-index
```

| Option       | Description                                              | Example                  |
|--------------|----------------------------------------------------------|--------------------------|
| Start date   | Start date for commit range.                             | `--start-date=2025-01-01`|
| End date     | End date for commit range.                               | `--end-date=2025-12-31`  |
| Min shared   | Minimum number of shared commits (default: 2).           | `--min-shared=5`         |
| Output       | Output format (`text`, `json`, or `csv`).               | `--output=json`          |

```bash
smm code pairing-index --start-date=2025-01-01 --end-date=2025-06-30 --min-shared=5
```

:::

## Big O Classification

Analyzes source files for algorithmic complexity risks, assigning a Big O classification and score to each file.

:::tabs key:cli
== Dashboard

The Big O Classification card lists analyzed files with their detected complexity classification and score. The card
includes a search field backed by the `big_o_search` query parameter and a sortable score column.

== CLI

```bash
smm code big-o
```

| Option        | Description                                                  | Example                        |
|---------------|--------------------------------------------------------------|--------------------------------|
| Search        | Filter files by repository-relative path.                    | `--search=src/services`        |
| Ignore files  | Comma-separated patterns to ignore.                          | `--ignore-files=*.test.ts`     |
| Include only  | Comma-separated patterns to include exclusively.             | `--include-only=src/**`        |
| File          | Show line-level Big O analysis for a specific file.          | `--file=src/utils/sort.ts`     |
| Limit         | Maximum files to analyze when listing summaries (default: 200). | `--limit=50`               |
| Output        | Output format (`text`, `json`, or `csv`).                   | `--output=csv`                 |

```bash
smm code big-o --search=src --limit=50 --output=json
```

:::

## Test smells

Counts test smells in the local test suite. The detector sends test files to [AromaDr](https://github.com/publiosilva/aromadr)
— a language-independent test-smell analyzer — which parses C#, Java, JavaScript, TypeScript, and Python test files and
applies ten rule-based smells: Assertion Roulette, Conditional Test Logic, Duplicate Assert, Empty Test, Exception
Handling, Ignored Test, Magic Number, Redundant Print, Sleepy Test, and Unknown Test.

AromaDr runs as a separate service. You can start it yourself, or let SMM start and wait for it:

```bash
# Let SMM start the container, wait for it to be ready, then analyze
smm code test-smells run

# Or start it manually
docker run --rm -it -p 3000:3000 publioblenilio/aromadr
```

`smm code test-smells run` starts the `publioblenilio/aromadr` container on port 3000, waits for it to
become ready, then fetches and analyzes the test suite. Use `--container-name`, `--container-image`, and
`--port` to customize the container, plus the same language/framework/include/ignore/limit filters as
`detect`. When you connect to an already-running or remote AromaDr instead, set `aromadr_url`
(default `http://localhost:3000`); see [Configuration](./configuration.md).

:::tabs key:cli
== Dashboard

The **Test Smells** card in the Source Code tab shows the total smell count, the affected tests, the smells-per-test
ratio, a per-type breakdown, and the tests that contain smells.

== CLI

```bash
smm code detect test-smells --refresh
```

| Option     | Description                                                     | Example                    |
|------------|-----------------------------------------------------------------|----------------------------|
| Language   | Only analyze test files of this language.                        | `--language=typescript`    |
| Framework  | Only analyze test files using this framework.                    | `--framework=jest`         |
| Include    | Comma-separated repository-relative include patterns.            | `--include=src/**`         |
| Ignore     | Comma-separated repository-relative ignore patterns.             | `--ignore=**/legacy/**`    |
| Limit      | Maximum test files to analyze (default: 500).                    | `--limit=100`              |
| Refresh    | Re-run analysis instead of using cached results.                 | `--refresh`                |
| Output     | Output format (`text` or `json`).                                | `--output=json`            |

```bash
smm code detect test-smells --language typescript --framework jest --refresh --output json
```

To start AromaDr automatically before analyzing:

```bash
smm code test-smells run --language typescript
```

:::

The detector records files that AromaDr cannot parse as failed rather than stopping the run; the report's
`failedFiles` summary surfaces them. The REST and MCP read the persisted analysis, so they never trigger a re-analysis.

## 1:1 test file mapping

Measures the proportion of production source files that map to exactly one test file (1:1). A 1:1 mapping indicates
that a test file is coupled to a specific production file, which is a useful signal when planning refactoring:
changing that production file usually requires updating its paired test. The detector reads the file tree under
`git_repository_location` and skips build and dependency directories such as `node_modules`, `dist`, and `coverage`.

:::tabs key:cli
== Dashboard

The **1:1 Test File Mapping** card in the Source Code tab shows the 1:1 proportion, production and test file counts,
production files without tests, production files with multiple tests, orphan test files, and a table of production
files that are not mapped 1:1.

== CLI

```bash
smm code detect one-to-one-test-files
```

| Option  | Description                                                     | Example                    |
|---------|-----------------------------------------------------------------|----------------------------|
| Include | Comma-separated repository-relative include patterns.            | `--include=src/**`         |
| Ignore  | Comma-separated repository-relative ignore patterns.             | `--ignore=**/legacy/**`    |
| Output  | Output format (`text` or `json`).                                | `--output=json`            |

### Example - 1:1 test file mapping

```bash
smm code detect one-to-one-test-files --include='src/**' --output=json
```

Output (`text`):

```text
1:1 Test File Mapping:

Production files: 3
Test files: 2
1:1 production-to-test pairs: 2
1:1 proportion: 66.67%
Production files without tests: 1
Production files with multiple tests: 0
Orphan test files: 0
Test files per production file: 0.67

Production files with exactly one test file:
  - src/cart.ts -> src/cart.test.ts
  - src/inventory.ts -> src/inventory.spec.ts

Production files without or with multiple tests:
  - src/pricing.ts: no test files
```

Pass `--output=json` for the full detector report. Its `summary` includes `totalProductionFiles`, `totalTestFiles`,
`oneToOnePairs`, `oneToOnePercent`, `productionFilesWithoutTests`, `productionFilesWithMultipleTests`,
`orphanTestFileCount`, `orphanTestFiles`, and `testFilesPerProductionFile`.

:::

The REST API exposes the detector through `GET /code/detect?detector=one-to-one-test-files` and accepts `include_only`
and `ignore_files` query parameters. The MCP tool `smm_detect_code` runs the same detector with `detector:
"one-to-one-test-files"` plus optional `includePatterns` and `ignorePatterns`. Both are read-only.

### How It Computes and Filters

1. Discovers files under `git_repository_location`, excluding build and dependency directories.
2. Classifies test files with the shared test-path rules and classifies production files by source-code extension.
3. Pairs each test file to a production file by removing test directories and test naming affixes (for example
   `*.test.ts`, `*.spec.ts`, `test_*.py`, `*_test.go`, `*Test.java`, `*_spec.rb`), checking `src/test` → `src/main`
   layouts and common source roots, then falling back to a unique stem match. Ambiguous matches remain orphan test
   files instead of being guessed.
4. Reports production files with exactly one mapped test file as matched (1:1); production files with zero or multiple
   test files are unmatched. `matchPercent` / `summary.oneToOnePercent` is the share of production files mapped 1:1.

## Dashboard coverage

The Source Code tab is backed by:

- `GET /code/code-churn`
- `GET /code/coupling`
- `GET /code/entity-churn`
- `GET /code/entity-effort`
- `GET /code/entity-ownership`
- `GET /code/pairing-index`
- `GET /code/big-o`
- `GET /code/detect`

## Dashboard filters

Use these filters in the Source Code dashboard tab.

### Date range filters

| Dashboard filter | Backend query parameter |
|------------------|-------------------------|
| `startDate`      | `start_date`            |
| `endDate`        | `end_date`              |
| `timezone`       | `timezone`              |

### Source Code-specific filters

| Dashboard filter            | Backend query parameter |
|-----------------------------|-------------------------|
| `ignorePatternFiles`        | `ignore_files`          |
| `includePatternFiles`       | `include_only`          |
| `authorSelectSourceCode[]`  | `authors`               |
| `topEntries`                | `top`                   |
| `typeChurn`                 | `type_churn`            |

For list filters (`[]`), the dashboard sends comma-separated values.

The shared date picker, timezone behavior, saved views, and tab navigation are documented in
[Dashboard](./dashboard.md).

### Pattern filtering notes

For include and ignore patterns:

- Plain text values perform substring match.
- Glob-like patterns are supported (`*`, `**`, `?`).
- If the pattern has no `/`, matching is applied to file name (basename).

Examples:

- `*.test.ts`
- `src/**`
- `node_modules/*`
