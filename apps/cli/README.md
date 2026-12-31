# @smmachine/cli

Command-line interface for Software Metrics Machine.

## Installation

```bash
npm install -g @smmachine/launcher
```

## Quick start

```bash
# 1. Create a data directory
mkdir -p ~/.smm-data

# 2. Create config
cat > ~/.smm-data/smm_config.json <<EOF
{
  "projects": [{
    "git_provider": "github",
    "github_token": "ghp_...",
    "github_repository": "owner/repo",
    "git_repository_location": "/path/to/local/clone",
    "main_branch": "main"
  }]
}
EOF

# 3. Export the data dir and check config is valid
export SMM_STORE_DATA_AT=~/.smm-data
smm health-check

# 4. Fetch data and start the dashboard
smm change-requests fetch --start-date 2025-01-01 --end-date 2025-06-01
smm pipelines fetch --start-date 2025-01-01 --end-date 2025-06-01 --by-day
smm dashboard serve
```

## Configuration

`SMM_STORE_DATA_AT` (optional) — path to the directory where `smm_config.json` lives and where all fetched data is stored.
When unset, the data directory is resolved from the `store_data_at` value saved in the user settings file
(`$XDG_CONFIG_HOME/smm/config.json`, falling back to `~/.config/smm/config.json`). The environment variable always wins
over the saved default. Run `smm project configure` once to save a default data directory and skip the env var in future
sessions.

### Interactive project configuration

The easiest way to create or update `smm_config.json` is the interactive wizard:

```bash
smm project configure
```

The wizard asks for the Git provider, repository, branch, tokens, and optional Jira / SonarQube integrations, then
writes the file for you. If no data directory is available yet (neither `SMM_STORE_DATA_AT` nor a saved default), it
asks for a data directory, creates it, and saves it as the default in the user settings file so future commands reuse
it. List the configured projects with:

```bash
smm project list
```

### `smm_config.json` schema

```json
{
  "projects": [
    {
      "git_provider": "github",
      "github_token": "ghp_...",
      "github_repository": "owner/repo",
      "git_repository_location": "/absolute/path/to/local/clone",
      "main_branch": "main",
      "deployment_frequency_targets": [{ "pipeline": ".github/workflows/ci.yml", "job": "deploy" }],
      "test_targets": [{ "pipeline": ".github/workflows/ci.yml", "job": "test", "kind": "unit" }],
      "log_level": "INFO",
      "store_logs": true,
      "rest_cache_ttl_seconds": 43200,
      "timezone": "Europe/Madrid",
      "issues_provider": "jira",
      "jira_url": "https://xxx.atlassian.net",
      "jira_email": "user@example.com",
      "jira_token": "...",
      "jira_project": "KAN",
      "sonar_url": "https://sonarcloud.io",
      "sonar_token": "...",
      "sonar_project": "...",
      "sonar_local_runner_token": "..."
    }
  ]
}
```

Multiple projects are supported. Select the active one with `smm --project owner/repo <command>`.
If `--project` is omitted, SMM uses the first project in the `projects` array before resolving project-specific
environment variables.

Project configuration can be provided through project-specific environment variables instead of `smm_config.json`.
Uppercase the `github_repository` value and replace non-alphanumeric
characters with `_`, then append the setting environment variable name:

```bash
export BLA_123_GITHUB_TOKEN=xxx   # used for github_repository "bla/123"
export BLA_123_JIRA_TOKEN=xxx     # used for github_repository "bla/123"
export BLA_123_SMM_TIMEZONE=UTC   # used for github_repository "bla/123"
```

`SMM_STORE_DATA_AT` is the only global configuration environment variable. Generic variables such as
`GITHUB_TOKEN`, `JIRA_TOKEN`, `SONAR_TOKEN`, `SMM_TIMEZONE`, and `GIT_REPOSITORY_PATH` are not used. When
`SMM_STORE_DATA_AT` is unset, the data directory is resolved from the `store_data_at` user setting.

## Global options

```
-V, --version           output the version number
--debug                 enable debug logging
--project <name>        select active project by github_repository value
-h, --help              display help
```

## Logging

SMM writes logs from the CLI to the console (stderr for warnings/errors, stdout for info/debug). Logging can also be written
to a file inside the project data directory.

### Level resolution

The log level is resolved in this order (highest precedence first):

1. `--debug` flag or `DEBUG` environment variable — forces `DEBUG` level
2. `<REPO>_LOGGING_LEVEL` environment variable — project-specific override (e.g. `OWNER_REPO_LOGGING_LEVEL=INFO`)
3. `log_level` in `smm_config.json` — per-project setting
4. `CRITICAL` — built-in default (only fatal errors are shown)

If an invalid value is provided (e.g. `log_level: "TRACE"`), it falls back to `CRITICAL` with a warning.

```bash
# Quick debug
smm --debug change-requests summary

# Via environment
DEBUG=true smm change-requests summary

# Per-project config
export OWNER_REPO_LOGGING_LEVEL=INFO
smm --project owner/repo change-requests summary
```

### File logging

Set `store_logs: true` in `smm_config.json` or `<REPO>_STORE_LOGS=true` to write logs to
`<storeData>/<provider>_<owner_repo>/smm.log`. File output uses the same format and level filtering as console output.

### Valid levels

| Level      | Console output         | Use case                        |
| ---------- | ---------------------- | ------------------------------- |
| `DEBUG`    | All messages           | Development / troubleshooting   |
| `INFO`     | Info, warnings, errors | General usage                   |
| `WARN`     | Warnings and errors    | Production (moderate verbosity) |
| `ERROR`    | Errors only            | Production                      |
| `CRITICAL` | Fatal errors only      | Silent operation (default)      |

## Outliers and weekend filtering

Some metric commands support data cleaning options before computing the final average.

```
--weekends <mode>       include|exclude|weekends_only  (default: include)
--outlier-mode <mode>   include|flag|exclude           (default: include)
```

`--weekends` controls which samples are considered:

- `include`: keep all samples.
- `exclude`: use only weekday samples.
- `weekends_only`: use only Saturday and Sunday samples.

`--outlier-mode` controls how unusually high or low samples are handled:

- `include`: compute metrics from all samples and do not report outliers.
- `flag`: compute metrics from all samples and report detected outliers.
- `exclude`: remove detected outliers before computing metrics and report what was removed.

Outliers are detected with the interquartile range rule: values below `Q1 - 1.5 * IQR` or above `Q3 + 1.5 * IQR` are
marked as outliers. Weekend filtering runs before outlier detection, so outlier bounds are calculated from the selected
weekday/weekend sample set.

These options are available on:

- `smm change-requests review-time`
- `smm change-requests open-time`
- `smm change-requests comments`
- `smm pipelines summary`
- `smm pipelines runs-duration`
- `smm pipelines jobs-summary`
- `smm pipelines jobs-time-execution`
- `smm pipelines jobs-steps-time`
- `smm pipelines jobs-by-status`
- `smm pipelines lead-time`

## Matrix jobs (parallel legs)

Providers such as GitHub Actions fan a matrix job out into several parallel legs and append a parenthesized index to
each leg's name, for example `test (1)`, `test (2)`, `test (3)`. Because these legs run concurrently, they all occupy
the same window of wall-clock time — running them in parallel does not multiply the elapsed time.

SMM collapses all parallel matrix legs onto their base name before computing job metrics. **The base name is the
only name shown** — the individual `test (1)`, `test (2)`, `test (3)` leg names never appear; they are aggregated
into a single `test` entry. Only the trailing numeric index is stripped, so meaningful parentheses earlier in the
name are preserved — for instance `deploy (prod) (1)` is normalized to `deploy (prod)` and displayed as
`deploy (prod)`, not as `deploy`.

This applies to every job-based calculation: `jobs-summary`, `jobs-time-execution`, `jobs-steps-time`,
`jobs-by-status`, `jobs-duration`, and the deployment-frequency target matching. Run-level duration
(`runs-duration`, `summary`) is computed from the earliest job start and the latest job completion across the whole
run, so it is already parallel-aware and is unaffected by this normalization.

## Commands

### `smm change-requests` — Change request operations

#### `smm change-requests fetch`

Fetch change requests from the configured Git provider.

```
--force               force re-fetch even if data already exists
--update              incremental update: fetch only newer items and merge with cache
--start-date <date>   change requests created on or after this date (ISO 8601)
--end-date <date>     change requests created on or before this date (ISO 8601)
```

#### `smm change-requests fetch-comments`

Fetch change request comments.

```
--force               force re-fetch
--update              incremental update
--start-date <date>   filter change requests by creation date on or after (ISO 8601)
--end-date <date>     filter change requests by creation date on or before (ISO 8601)
```

#### `smm change-requests summary`

View change request summary statistics.

```
--start-date <date>
--end-date <date>
--authors <list>              comma-separated authors to include
--exclude-authors <list>      comma-separated authors to exclude
--exclude-commenters <list>   comma-separated commenters to exclude
--labels <list>               comma-separated labels to filter by
--raw-filters <filters>       raw filter string (e.g. status=draft,author=john)
--output <format>             text|json  (default: text)
```

#### `smm change-requests by-month`

View change request metrics grouped by month.

```
--start-date <date>
--end-date <date>
--exclude-authors <list>
--exclude-commenters <list>
--output <format>             text|json  (default: text)
```

#### `smm change-requests by-week`

View change request metrics grouped by week. Same options as `by-month`.

#### `smm change-requests through-time`

View change requests opened and closed over time (daily/weekly/monthly).

```
--start-date <date>
--end-date <date>
--authors <list>
--exclude-authors <list>
--exclude-commenters <list>
--labels <list>
--aggregate-by <period>       day|week|month  (default: week)
--raw-filters <filters>
--output <format>             text|json  (default: text)
```

#### `smm change-requests by-author`

View change requests grouped by author.

```
--start-date <date>
--end-date <date>
--authors <list>
--exclude-authors <list>
--exclude-commenters <list>
--labels <list>
--top <number>                show top N authors  (default: 10)
--raw-filters <filters>
--output <format>             text|json  (default: text)
```

#### `smm change-requests review-time`

View review time (days) by author. Same options as `by-author`, plus the outlier and weekend filtering options.

#### `smm change-requests open-time`

View change request open time (days) aggregated by period.

```
--start-date <date>
--end-date <date>
--authors <list>
--exclude-authors <list>
--exclude-commenters <list>
--labels <list>
--aggregate-by <period>       day|week|month  (default: week)
--raw-filters <filters>
--output <format>             text|json  (default: text)
--weekends <mode>             include|exclude|weekends_only  (default: include)
--outlier-mode <mode>         include|flag|exclude  (default: include)
```

#### `smm change-requests comments`

View number of comments per change request. Same options as `open-time`.

#### `smm change-requests description-quality`

Analyse the quality of change request descriptions (length, structure, testing evidence, issue references, links, code blocks, and screenshots).

```
--start-date <date>
--end-date <date>
--authors <list>
--exclude-authors <list>
--exclude-commenters <list>
--labels <list>
--raw-filters <filters>
--top <number>                number of lowest/highest scoring change requests  (default: 10)
--weekends <mode>             include|exclude|weekends_only  (default: include)
--output <format>             text|json  (default: text)
--filter <name>               apply a saved filter
```

#### `smm change-requests detect test-file-review-comments`

Show the share of change request review comments attached to test files.

```
--start-date <date>
--end-date <date>
--authors <list>
--exclude-authors <list>
--exclude-commenters <list>
--labels <list>
--status <status>             open|closed|merged|draft
--raw-filters <filters>
--weekends <mode>             include|exclude|weekends_only  (default: include)
--outlier-mode <mode>         include|flag|exclude  (default: include)
--output <format>             text|json  (default: text)
--filter <name>               apply a saved filter
```

---

### `smm pipelines` — Pipeline/workflow operations

#### `smm pipelines fetch`

Fetch pipeline runs from the configured Git provider.

```
--force               force re-fetch
--update              incremental update
--start-date <date>   runs created on or after (ISO 8601)
--end-date <date>     runs created on or before (ISO 8601)
--raw-filters <f>     raw filters (e.g. status=success,branch=main)
--by-day              fetch day by day instead of all at once (recommended for large datasets)
```

#### `smm pipelines fetch-jobs`

Fetch pipeline jobs.

```
--force
--update
--run-start-date <date>   filter by pipeline creation date on or after
--run-end-date <date>     filter by pipeline creation date on or before
--raw-filters <f>
--by-day
```

#### `smm pipelines summary`

Display a summary of pipeline runs.

```
--max-workflows <n>   maximum number of workflows to list  (default: 10)
--start-date <date>
--end-date <date>
--raw-filters <f>
--output <format>     text|json  (default: text)
--weekends <mode>     include|exclude|weekends_only  (default: include)
--outlier-mode <mode> include|flag|exclude  (default: include)
```

#### `smm pipelines by-status`

View pipeline runs grouped by status.

```
--start-date <date>
--end-date <date>
--output <format>     text|json  (default: text)
```

#### `smm pipelines runs-duration`

View pipeline run durations.

```
--start-date <date>
--end-date <date>
--workflow <name>     filter by workflow name
--output <format>     text|json  (default: text)
--weekends <mode>     include|exclude|weekends_only  (default: include)
--outlier-mode <mode> include|flag|exclude  (default: include)
```

#### `smm pipelines runs-by`

View pipeline runs by time period.

```
--start-date <date>
--end-date <date>
--period <period>     day|week|month  (default: week)
--output <format>     text|json  (default: text)
```

#### `smm pipelines jobs-summary`

Display a summary of pipeline jobs.

```
--max-jobs <n>        maximum number of jobs to list  (default: 20)
--start-date <date>
--end-date <date>
--output <format>     text|json  (default: text)
--weekends <mode>     include|exclude|weekends_only  (default: include)
--outlier-mode <mode> include|flag|exclude  (default: include)
```

#### `smm pipelines jobs-time-execution`

View pipeline job execution times.

```
--start-date <date>
--end-date <date>
--job <name>          filter by job name
--output <format>     text|json  (default: text)
--weekends <mode>     include|exclude|weekends_only  (default: include)
--outlier-mode <mode> include|flag|exclude  (default: include)
```

#### `smm pipelines jobs-steps-time`

View pipeline job steps execution times.

```
--start-date <date>
--end-date <date>
--job <name>
--output <format>     text|json  (default: text)
--weekends <mode>     include|exclude|weekends_only  (default: include)
--outlier-mode <mode> include|flag|exclude  (default: include)
```

#### `smm pipelines jobs-by-status`

View pipeline jobs grouped by status.

```
--start-date <date>
--end-date <date>
--output <format>     text|json  (default: text)
--weekends <mode>     include|exclude|weekends_only  (default: include)
--outlier-mode <mode> include|flag|exclude  (default: include)
```

#### `smm pipelines deployment-frequency`

Calculate deployment frequency (DORA metric).

```
--start-date <date>
--end-date <date>
--period <period>     day|week|month  (default: week)
--output <format>     text|json  (default: text)
```

#### `smm pipelines lead-time`

Calculate lead time for changes (DORA metric).

```
--start-date <date>
--end-date <date>
--pipeline <path>      limit to a single deployment target pipeline
--job <name>           limit to a single deployment target job
--raw-filters <filters>
--output <format>      text|json  (default: text)
--weekends <mode>      include|exclude|weekends_only  (default: include)
--outlier-mode <mode>  include|flag|exclude  (default: include)
--filter <name>        apply a saved filter
```

#### `smm pipelines detect <detector>`

Run a read-only pipeline detector over cached pipeline history. Supported detectors:

| Detector | Description |
| --- | --- |
| `flaky-tests` | Test steps that passed in some runs and failed in others (including rerun flakes). |
| `test-failure-rate` | Failure rate of test steps, optionally filtered by a minimum rate. |
| `test-suite-duration` | Execution time of the configured test-suite jobs. |
| `test-suite-continuity` | Whether configured `test_targets` jobs run in every matching pipeline run. |
| `integration-test-executions` | Counts executions of `test_targets` entries whose `kind` is `integration`. |

Shared options:

```
--start-date <date>
--end-date <date>
--event <events>              comma-separated events, e.g. push,pull_request
--output <format>             text|json  (default: text)
```

Detector-specific options:

```
--min-runs <number>           flaky-tests (default: 2), test-failure-rate (default: 2), test-suite-duration (default: 1)
--min-failure-rate <rate>     test-failure-rate: 0 to 1  (default: 0)
--min-coverage <ratio>        test-suite-continuity: 0 to 1  (default: 1)
```

Examples:

```bash
smm pipelines detect flaky-tests --start-date 2026-01-01 --end-date 2026-01-31
smm pipelines detect test-suite-continuity --min-coverage 0.8
smm pipelines detect integration-test-executions --event push,pull_request
```

---

### `smm code` — Code analysis operations

> Code analysis requires a local git clone of the repository (`git_repository_location` in config).
> `smm code codemaat-fetch` additionally requires **Java** to be installed.

#### `smm code big-o`

List Big O complexity classification for source files, or show line-level analysis for one file.

```
--search <text>               filter files by repository-relative path
--ignore-files <patterns>     comma-separated repository-relative patterns to ignore
--include-only <patterns>     comma-separated repository-relative patterns to include
--file <path>                 show line-level analysis for a repository-relative file
--limit <number>              maximum files to analyze when listing summaries  (default: 200)
--output <format>             text|json|csv  (default: text)
```

#### `smm code fetch-commits`

Analyze change sets from the git repository. Run this before `codemaat-fetch`.

```
--start-date <date>
--end-date <date>
--authors <list>      comma-separated authors to filter
--force               bypass cache and re-read from git
--buffer <size>       max buffer in MB for git output  (default: 100)
--output <format>     text|json  (default: text)
```

#### `smm code codemaat-fetch`

Run CodeMaat analysis and produce CSV output. Requires `fetch-commits` to have run first. Requires Java.

```
--start-date <date>   required
--end-date <date>
--subfolder <path>    subfolder within the repo to analyze  (default: repo root)
--group-depth <n>     optional directory depth for auto-generated architectural grouping  (default: 2)
--force               regenerate CSV files even if they exist
--output <format>     text|json  (default: text)
```

#### `smm code summary`

View code summary with pairing insights.

```
--start-date <date>
--end-date <date>
--output <format>     text|json|csv  (default: text)
```

#### `smm code churn`

Calculate code churn metrics.

```
--start-date <date>
--end-date <date>
--authors <list>
--output <format>     text|json|csv  (default: text)
```

#### `smm code coupling`

Analyze code coupling between modules.

```
--start-date <date>
--end-date <date>
--min-coupling <n>    minimum coupling threshold  (default: 0.3)
--output <format>     text|json|csv  (default: text)
```

#### `smm code entity-churn`

Calculate entity-level churn metrics.

```
--start-date <date>
--end-date <date>
--top <n>             show top N entities  (default: 20)
--output <format>     text|json|csv  (default: text)
```

#### `smm code entity-effort`

Calculate entity effort metrics. Same options as `entity-churn`.

#### `smm code entity-ownership`

Analyze entity ownership by developer.

```
--start-date <date>
--end-date <date>
--entity <path>       specific file/entity to analyze
--output <format>     text|json|csv  (default: text)
```

#### `smm code detect test-smells`

Count test smells in the local test suite. Reads cached AromaDr analysis unless `--refresh` is set.

```
--language <language>         filter test files by language
--framework <framework>       filter test files by framework
--include <patterns>          comma-separated repository-relative include patterns
--ignore <patterns>           comma-separated repository-relative ignore patterns
--limit <number>              maximum test files to analyze  (default: 500)
--refresh                     re-run analysis instead of using cached results
--output <format>             text|json  (default: text)
```

#### `smm code detect one-to-one-test-files`

Show the proportion of production files with exactly one test file.

```
--include <patterns>          comma-separated repository-relative include patterns
--ignore <patterns>           comma-separated repository-relative ignore patterns
--output <format>             text|json  (default: text)
```

#### `smm code test-smells run`

Start the AromaDr container and analyze the local test suite.

```
--container-name <name>       AromaDr container name  (default: aromadr)
--container-image <image>     AromaDr Docker image  (default: publioblenilio/aromadr)
--port <port>                 host port mapped to the AromaDr backend  (default: 3000)
--language <language>
--framework <framework>
--include <patterns>
--ignore <patterns>
--limit <number>              maximum test files to analyze  (default: 500)
--output <format>             text|json  (default: text)
```

#### `smm code pairing-index`

Calculate developer pairing index.

```
--start-date <date>
--end-date <date>
--min-shared <n>      minimum shared commits  (default: 2)
--output <format>     text|json|csv  (default: text)
```

---

### `smm issues` — issue tracker operations

Provider-agnostic commands for the configured issue tracker (`issues_provider`: `jira`, `github`, or `jira-csv`).

#### `smm issues fetch`

Fetch issues from the configured issue tracker. JSON output includes `storyPoints` when the provider exposes a story
points field: a number for Jira (`jira_story_points_field`) and Jira CSV (`Story Points`), or the GitHub issue field
value (`github_story_points_field`), which is usually a string such as `Medium` for the `Effort` field.

```
--force
--update              incremental update
--start-date <date>
--end-date <date>
--status <status>     filter by issue status
--label <labels>      comma-separated labels
--output <format>     text|json  (default: text)
```

#### `smm issues fetch-comments`

Fetch comments for one issue, or every comment created inside a window.

```
--issue <key>         specific issue key; omit to fetch a window
--start-date <date>
--end-date <date>
--force
--update              incremental update
--output <format>     text|json  (default: text)
```

#### `smm issues detect <detector>`

Run a read-only issue detector over cached issues. Supported detectors:

| Detector | Description |
| --- | --- |
| `bdd-style` | Share of issues whose description or title follows Given/When/Then. |
| `author-proportion` | Share of tickets created by each author. |
| `spike-proportion` | Share of tickets whose title marks them as spikes. |
| `bug-ratio` | Share of tickets classified as bugs by title or label. |
| `scope-updates` | Share of tickets updated after creation. |
| `commit-ticket-linkage` | Share of commits whose message references a ticket. |

Shared options for `bdd-style`, `author-proportion`, `spike-proportion`, `bug-ratio`, and `scope-updates`:

```
--start-date <date>
--end-date <date>
--status <status>
--label <labels>
--output <format>     text|json  (default: text)
```

`commit-ticket-linkage` accepts only `--output <format>` and runs over all cached commits (`smm code fetch-commits`) and issues (`smm issues fetch`).

---

### `smm sonarqube` — SonarQube integration operations

#### `smm sonarqube analysis run`

Start a local SonarQube instance (if needed) and run sonar-scanner via Docker.

```
--container-server-name <name>     (default: sonarqube)
--scanner-container-name <name>    (default: sonarqube-scanner)
--container-server-image <image>   (default: sonarqube:26.12.0.136340-community)
--scanner-image <image>            (default: sonarsource/sonar-scanner-cli)
--data-dir <path>                  host path mounted to /opt/sonarqube/data  (default: ./sonarqube_data)
--server-port <port>               host port mapped to SonarQube 9000  (default: 9000)
--scanner-host-url <url>           SONAR_HOST_URL passed to scanner
--scanner-token <token>            SONAR_TOKEN passed to scanner
--properties <value>               raw SONAR_SCANNER_OPTS value
--admin-user <user>                (default: admin)
--admin-password <password>        (default: admin)
```

#### `smm sonarqube fetch-measures`

Fetch quality measures from SonarQube.

```
--metrics <list>      comma-separated metrics  (default: coverage,sqale_rating,complexity,duplicated_lines_density)
--local               use sonar_local_runner_token instead of sonar_token
--output <format>     text|json  (default: text)
```

#### `smm sonarqube fetch-component-tree`

Fetch component tree with metrics.

```
--component <key>     component key  (default: configured sonar_project)
--depth <n>           tree depth, -1 for all  (default: -1)
--metrics <list>      (default: complexity,cognitive_complexity,ncloc,sqale_rating,coverage)
--local
--output <format>     text|json  (default: text)
```

#### `smm sonarqube fetch-historical-measures`

Fetch historical measures from SonarQube.

```
--metrics <list>      (default: sqale_rating,coverage,duplicated_lines_density)
--start-date <date>
--end-date <date>
--update              incremental update since last sync
--save <file>         save results to a JSON file at the given path
--local
--output <format>     text|json  (default: text)
```

---

### `smm architecture` — Architecture snapshots and views

Generate, list and export persisted architecture snapshots. Generation is a CLI-only write path; the dashboard and
REST API only read existing snapshots.

#### `smm architecture generate`

Generate and persist an architecture snapshot from git history.

```
--start-date <date>    start date for git-history input (YYYY-MM-DD)
--end-date <date>      end date for git-history input (YYYY-MM-DD)
--refresh-git          force refreshing commits from the git repository
--output <format>      text|json  (default: text)
```

#### `smm architecture list-snapshots`

List persisted architecture snapshot ids and their available view levels.

```
--output <format>      text|json  (default: text)
```

#### `smm architecture export`

Export a view from the latest (or a selected) persisted snapshot.

```
--snapshot-id <id>     snapshot id  (default: latest)
--view <level>         context|container|component|code  (default: container)
--format <format>      json|mermaid  (default: json)
```

---

### `smm engineering-health` — Cross-metric progress over time

Use this command to compare delivery, quality, collaboration, and architecture signals across two windows.
It is useful for tech leaders tracking whether engineering practices are improving sprint over sprint,
month by month, and quarter by quarter.

#### `smm engineering-health evaluate`

```
--metric <ids>                comma-separated metric ids (optional)
--category <name>             delivery|quality|collaboration|architecture (optional)
--start-date <date>           current window start date (YYYY-MM-DD)
--end-date <date>             current window end date (YYYY-MM-DD)
--compare-start-date <date>   previous window start date (YYYY-MM-DD)
--compare-end-date <date>     previous window end date (YYYY-MM-DD)
--change-request-labels <labels>  comma-separated change request labels filter (change request metrics only)
--period <period>             day|week|month  (default: week)
--weekends <mode>             include|exclude|weekends_only  (default: include)
--outlier-mode <mode>         include|flag|exclude  (default: include)
--output <format>             text|json  (default: text)
```

Examples for leadership reviews:

```bash
# Sprint over sprint (2 weeks vs previous 2 weeks)
smm engineering-health evaluate \
  --category delivery \
  --start-date 2026-07-01 --end-date 2026-07-14 \
  --compare-start-date 2026-06-17 --compare-end-date 2026-06-30 \
  --period week

# Month by month (current month vs previous month)
smm engineering-health evaluate \
  --metric coverage,duplication,complexity,review-time,pair-programming \
  --start-date 2026-07-01 --end-date 2026-07-31 \
  --compare-start-date 2026-06-01 --compare-end-date 2026-06-30 \
  --period month \
  --weekends exclude \
  --outlier-mode flag

# Quarter by quarter (Q3 vs Q2)
smm engineering-health evaluate \
  --category collaboration \
  --start-date 2026-07-01 --end-date 2026-09-30 \
  --compare-start-date 2026-04-01 --compare-end-date 2026-06-30 \
  --period month \
  --output json
```

Tip: use `--output json` in leadership reviews to store results and build a recurring trend report pipeline.

---

### `smm metrics` — Inspect the metric catalog

#### `smm metrics list`

List catalogued metrics with their stable ids and computation metadata (evidence, formula, notation).

```
--namespace <name>     cr|pl|code|sq|arch|issue|eh  (default: all)
--visibility <value>   public|internal  (default: all)
--output <format>      text|json  (default: text)
```

The same catalog is served by `GET /metrics`, the MCP tool `smm_list_metrics`, and the references page.

---

### `smm filters` — Manage saved filters

Saved filters are stored per project and reused by every dashboard section.

#### `smm filters list`

List saved filters.

```
--section <section>    pipelines|change-requests|source-code|architecture|sonarqube
--output <format>      text|json  (default: text)
```

#### `smm filters save <name>`

Save the current filter options as a named filter. `--section` is required; every other option mirrors the dashboard
filter fields.

```
--section <section>           section the filter belongs to (required)
--start-date <date>           start date (YYYY-MM-DD)
--end-date <date>             end date (YYYY-MM-DD)
--workflow-selector <name>    workflow name filter
--job-selector <name>         job name filter
--branch <branches>           comma-separated branches
--authors <authors>           comma-separated authors to include
--exclude-authors <authors>   comma-separated authors to exclude
--exclude-commenters <list>   comma-separated commenters to exclude
--labels <labels>             comma-separated labels
--change-request-status <s>   open|closed|merged|draft
--aggregate-by <period>       day|week|month
--weekends <mode>             include|exclude|weekends_only
--outlier-mode <mode>         include|flag|exclude
--raw-filters <filters>       raw provider filters
--ignore-pattern-files <p>    files to ignore
--include-pattern-files <p>   files to include
--top-entries <number>        top N entries
--type-churn <type>           churn type
--metric <metric>             Engineering Health metric
--category <category>         Engineering Health category
--compare-start-date <date>   comparison window start date
--compare-end-date <date>     comparison window end date
--period <period>             day|week|month
--sonarqube-remove-folders    strip folder prefix in SonarQube paths
--timezone <tz>               IANA timezone (for example America/Sao_Paulo)
```

#### `smm filters show <name>`

Show the stored values of a saved filter.

```
--output <format>      text|json  (default: text)
```

#### `smm filters delete <name>`

Delete a saved filter by name or id.

---

### `smm dashboard` — Dashboard operations

#### `smm dashboard serve`

Start the bundled REST API and webapp servers.

```
--webapp-port <port>   (default: 3000)
--rest-port <port>     (default: 3001)
--host <host>          (default: 0.0.0.0)
```

Requires a full build (`pnpm run build:npm` from the repo root) before first run.

---

### `smm mcp` — Model Context Protocol operations

#### `smm mcp server start`

Start the read-only MCP stdio server for agent clients.

```bash
SMM_STORE_DATA_AT=/path/to/smm-data smm mcp server start
```

The server exposes tools, resources and prompts over stdio and never writes to the data directory. See
[MCP server](../docs/mcp.md) for the tool list and client configuration.

---

### `smm tools` — Utility tools

#### `smm tools json-merge`

Merge multiple JSON files into one.

```
--input <pattern>     glob pattern for input files  (default: *.json)
--output <file>       output file path  (default: merged.json)
--pretty              pretty-print the output JSON
```

#### `smm tools sqlite-stats`

Inspect SQLite table sizes and payload distribution.

```
--path <path>         data directory or smm.sqlite file to inspect  (default: active project database)
--output <format>     text|json  (default: text)
```

### `smm health-check`

Analyze local cache data quality (missing, stale, invalid, coverage gaps).

```
--provider <name>      all|github|jira|sonarqube  (default: all)
--max-gap-days <days>  only report gaps larger than N days  (default: 1)
--output <format>      text|json  (default: text)
```

---

### `smm project` — Project configuration

Interactively configure projects stored in `smm_config.json`.

#### `smm project configure`

Create a new project or update an existing one through an interactive wizard. If no data directory is available yet
(neither `SMM_STORE_DATA_AT` nor a saved default in the user settings file), the wizard asks for the data directory,
creates it, and saves it as the default.

The wizard walks through the Git provider (github/gitlab), repository (`owner/repo`), local clone path, main branch,
provider token, optional Jira and SonarQube integrations, log level, timezone, store-logs settings, and the REST API
response cache TTL. Optional values are only written when provided, so updating a project keeps existing settings you
left untouched.

#### `smm project list`

List the configured projects from `smm_config.json`. Prints a hint asking you to run `smm project configure` first when
no data directory is available or no projects are configured yet.

#### `smm project delete`

Delete a project from `smm_config.json`.

```
--provider <name>      Git provider of the project to delete (github, gitlab)
--repository <name>    repository (owner/repo) of the project to delete
--yes                  skip the confirmation prompt
```

---

## Development

Requires **Node.js ≥ 26.13.1** and **pnpm ≥ 12.23.0**.

```bash
# Install dependencies from repo root
pnpm install

# Run CLI in dev mode (no build step needed)
# Use an absolute path — the dev script changes into apps/cli/ before running
SMM_STORE_DATA_AT=$(pwd)/.data pnpm run cli

# Run tests
pnpm --filter @smmachine/cli test
```
