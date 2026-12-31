---
outline: deep
---

# Issue tracking providers

Software Metrics Machine reads issues from one configurable issue tracker per project. Set
`issues_provider` to `jira`, `github`, or `jira-csv`; the CLI, REST API, MCP server and metric catalog
all use the same source.

> [!IMPORTANT]
> Before following the steps below, make sure you have followed the [Getting Started](./getting-started.md)
> guide to set up the project.

## Choosing a provider

```json
{
  "projects": [
    {
      "git_provider": "github",
      "github_repository": "owner/repo",
      "github_token": "ghp_...",
      "issues_provider": "github",
      "git_repository_location": "/path/to/repo"
    }
  ]
}
```

`issues_provider` is optional and defaults to `jira`, so existing Jira projects keep working
without a configuration change.

| Value      | Source                   | Required settings                                              |
| ---------- | ------------------------ | -------------------------------------------------------------- |
| `jira`     | Jira Cloud REST API      | `jira_url`, `jira_email`, `jira_token`, `jira_project`         |
| `github`   | GitHub REST API          | `github_repository` (`owner/repo`), `github_token`             |
| `jira-csv` | Jira CSV export on disk  | A `Jira.csv` export; set `timezone`                            |

Project-specific environment variables are also supported:

```bash
export OWNER_REPO_ISSUES_PROVIDER="github"
export OWNER_REPO_GITHUB_TOKEN="ghp_..."
```

### GitHub token scopes

- Public repositories: a token with public read access is enough.
- Private repositories: the token needs the `repo` scope.
- The same token used for change requests and pipelines can be reused.

### Jira setup

To read issues from Jira Cloud you need an API token associated with your Atlassian account.

1. Open <https://id.atlassian.com/manage-profile/security/api-tokens>.
2. Click **Create API token**.
3. Give it a label such as `software-metrics-machine`.
4. Copy the token immediately — Atlassian only shows it once.
5. Add it to the project configuration together with your Jira URL, email and project key:

```json
{
  "issues_provider": "jira",
  "jira_url": "https://your-domain.atlassian.net",
  "jira_email": "your-email@example.com",
  "jira_token": "your_jira_api_token",
  "jira_project": "PROJ"
}
```

The token inherits your Jira permissions, so the account must be able to browse the configured
`jira_project`. You can verify the credentials before running SMM:

```bash
curl -u "$JIRA_EMAIL:$JIRA_TOKEN" "$JIRA_URL/rest/api/3/myself"
```

A JSON payload with your user information means the token works. The [Jira provider](./jira.md)
page covers the full connection check and configuration reference.

### Jira CSV export (no API connection)

If you cannot or do not want to connect to Jira, export the issues from Jira and place the file at:

```
<SMM_STORE_DATA_AT>/<project>/Jira.csv
```

`<project>` is the same project folder SMM uses for the repository — the directory that contains
`smm.sqlite` and the provider subfolders, typically
`<store_data>/<git_provider>_<owner_repo>`. The file name is case-sensitive: `Jira.csv`.

Configure the project to use the file instead of the API:

```json
{
  "issues_provider": "jira-csv",
  "jira_url": "https://your-domain.atlassian.net",
  "timezone": "Europe/Madrid"
}
```

No `jira_email`, `jira_token` or `jira_project` is required for this mode. `jira_url` is optional and
is only used to build browsable issue links; `timezone` is covered below.

The export is read using its `Summary`, `Issue key`, `Issue Type`, `Status`, `Project key`,
`Assignee`, `Created`, `Updated`, `Resolved`, `Labels`, `Story Points`, `Description` and `Comment` columns.
Repeated `Labels` and `Comment` columns are supported, which is how Jira exports multiple labels and
comments per issue. The `Story Points` column is also read when Jira exports it as
`Custom field (Story Points)`.

> [!IMPORTANT]
> Jira CSV timestamps have **no timezone**. SMM interprets every `Created`, `Updated`, `Resolved` and
> comment timestamp in the project `timezone` setting. Set it to the timezone of the Jira account that
> produced the export (`Europe/Madrid`, `America/New_York`, `UTC`, …). If `timezone` is omitted, SMM
> falls back to `UTC`.
>
> Using the wrong timezone shifts issue and comment times by the offset and can move them across a day
> boundary, changing date-window results.

For example, the export value `09/Oct/26 12:15 PM` becomes:

| Project `timezone`         | Stored instant                 |
| -------------------------- | ------------------------------ |
| `Europe/Madrid` (UTC+2)    | `2026-10-09T10:15:00.000Z`     |
| `America/New_York` (UTC-4) | `2026-10-09T16:15:00.000Z`     |
| omitted (`UTC`)            | `2026-10-09T12:15:00.000Z`     |

> [!NOTE]
> The CSV is a snapshot. After replacing the file, run `smm issues fetch --force` to refresh the
> cache. Comments are read from the `Comment` columns and cached by `smm issues fetch-comments`.

## Fetching issues

```bash
smm issues fetch [OPTIONS]
```

| Option               | Description                                              |
| -------------------- | -------------------------------------------------------- |
| `--start-date DATE`  | Issues created on or after this ISO date or datetime     |
| `--end-date DATE`    | Issues created on or before this ISO date or datetime    |
| `--status STATUS`    | Jira status name, `open` / `closed` on GitHub, or the exported CSV status |
| `--label LABELS`     | Comma-separated labels (Jira `labels in`, GitHub `labels`) |
| `--force`            | Re-fetch even when the cache already has data            |
| `--update`           | Fetch only items updated since the latest cached item    |
| `--output FORMAT`    | `text` or `json` (default: `text`)                       |

Examples:

```bash
smm issues fetch --start-date 2026-01-01 --end-date 2026-03-31
smm issues fetch --status open --label bug,backend
smm issues fetch --update
```

## Story points

When the issue tracker exposes story points, SMM stores them on the issue as `storyPoints`:

- The `jira` provider requests the custom field configured by `jira_story_points_field` (default
  `customfield_10016`) and reads a numeric value from it (`storyPoints` is a number). See
  [Jira provider](./jira.md#configuration).
- The `github` provider reads the issue field configured by `github_story_points_field` (default
  `Effort`) from the issue's `issue_field_values`. GitHub issue fields are not numeric story points:
  single-select fields such as the default `Effort` (`High` / `Medium` / `Low`) store the selected
  option name as a string, and text fields store their text as a string (`storyPoints` is a
  string). Number fields keep their numeric value. The GitHub issues client requests API version
  `2026-03-10`, which exposes issue field values inline with each issue. For example:

  ```json
  {
    "issues_provider": "github",
    "github_story_points_field": "Effort"
  }
  ```

- The `jira-csv` provider reads the `Story Points` column (or `Custom field (Story Points)`) as a
  number.

`storyPoints` is therefore a union: numeric for Jira and Jira CSV, string or number for GitHub
depending on the chosen issue field's data type. A missing, null, multi-select or empty value is left
undefined; invalid values never fail the fetch. Story points are available in
`smm issues fetch --output json`, in `GET /api/metrics/issues`, in the MCP tool
`smm_get_issue_metrics`, and in the cached `issues.json` file.

## Fetching comments

```bash
smm issues fetch-comments [OPTIONS]
```

| Option              | Description                                                       |
| ------------------- | ----------------------------------------------------------------- |
| `--issue KEY`       | Fetch comments for one issue (`PROJ-123`, or `123` / `#123` on GitHub) |
| `--start-date DATE` | Comment creation start boundary                                   |
| `--end-date DATE`   | Comment creation end boundary                                     |
| `--force`           | Replace cached comments                                           |
| `--update`          | Merge comments updated since the latest cached comment            |
| `--output FORMAT`   | `text` or `json` (default: `text`)                                |

Examples:

```bash
# One issue
smm issues fetch-comments --issue PROJ-123

# Every comment created in a window
smm issues fetch-comments --start-date 2026-01-01 --end-date 2026-03-31

# Incremental update
smm issues fetch-comments --update
```

When neither `--issue` nor a date window is given, SMM fetches all comments. On Jira that is an
N+1 flow — one comments request per matching issue — so the CLI prints a warning before starting.
GitHub has a repository-wide comments endpoint and the Jira CSV provider reads comments from the
export, so neither needs the warning.

There is no `smm issues fetch-changelog` command. Jira changelog and GitHub timeline history are
not fetched in this version.

## Detectors

Issues also expose read-only **detectors** over the cached issue records.

### BDD style

Classifies issues by whether their text follows Given/When/Then style (case-insensitive, Gherkin-style). The description
is used first, falling back to the title.

```bash
smm issues detect bdd-style --start-date 2026-01-01 --end-date 2026-03-31
```

| Option       | Description                                                        | Example                |
| ------------ | ------------------------------------------------------------------ | ---------------------- |
| Start date   | Issues created on or after this date.                              | `--start-date=2026-01-01` |
| End date     | Issues created on or before this date.                             | `--end-date=2026-03-31`   |
| Status       | Issue status filter.                                               | `--status=open`           |
| Label        | Comma-separated labels to filter by.                               | `--label=bug,backend`     |
| Output       | Output format (`text` or `json`).                                  | `--output=json`           |

### Author proportion

Shows the proportion of tickets created by each author, grouping issues without a creator under `Unknown`.

```bash
smm issues detect author-proportion --start-date 2026-01-01 --end-date 2026-03-31
```

The same `--start-date`, `--end-date`, `--status`, `--label`, and `--output` options apply.

### Spike proportion

Shows the proportion of tickets whose title marks them as spikes. The detector performs a case-insensitive,
word-boundary match for `spike` against the issue title (the description is not inspected).

```bash
smm issues detect spike-proportion --start-date 2026-01-01 --end-date 2026-03-31
```

The same `--start-date`, `--end-date`, `--status`, `--label`, and `--output` options apply.

### Bug ratio

Shows the proportion of tickets classified as bugs. An issue counts as a bug when its title contains the word
`bug` (case-insensitive, word boundary, singular or plural — so `debug` does not match) or when one of its labels
is `bug` (case-insensitive exact match). The description is not inspected.

```bash
smm issues detect bug-ratio --start-date 2026-01-01 --end-date 2026-03-31 --output json
```

The same `--start-date`, `--end-date`, `--status`, `--label`, and `--output` options apply. The text output prints
the ticket totals and matched bug tickets:

```text
Bug Ticket Ratio

Tickets: 12
Bug tickets: 3
Non-bug tickets: 9
Bug ratio: 25.00%

Bug tickets:
- PROJ-4: Fix bug in checkout
- PROJ-7: Checkout crashes
- PROJ-9: Login fails
```

`matchPercent` is the bug ratio percentage (`bugTickets / totalTickets × 100`), `summary` carries `bugTickets`,
`nonBugTickets`, and `totalTickets`, and each matched item's evidence records whether it matched on `title` and/or
`label`. Use `--output json` for the full report with `matched`, `unmatched`, and `summary`.

### Scope updates

Shows tickets whose `updatedAt` timestamp is later than their `createdAt` timestamp. A ticket matches only when the
update timestamp is strictly later; missing or invalid timestamps are reported as unknown update status.

```bash
smm issues detect scope-updates --start-date 2026-01-01 --end-date 2026-03-31
```

The same `--start-date`, `--end-date`, `--status`, `--label`, and `--output` options apply. The text output prints
the ticket totals and the updated tickets:

```text
Ticket Updates After Creation

Tickets: 20
Updated after creation: 5
Not updated after creation: 13
Unknown update status: 2
Updated share: 25.00%

Updated tickets:
- PROJ-101: Add checkout validation
  Created: 2026-01-01T00:00:00.000Z · Last updated: 2026-01-15T00:00:00.000Z
```

`matchPercent` is the share of assessed tickets updated after creation, `summary` carries `totalTickets`,
`ticketsUpdatedAfterCreation`, `ticketsNotUpdatedAfterCreation`, and `unknownUpdateStatusTickets`, and each matched
item's evidence includes the creation and update timestamps plus elapsed days after creation. Use `--output json`
for the full report with `matched`, `unmatched`, and `summary`.

### Commit ticket linkage

Shows how many cached commits reference a ticket in the configured issue tracker. The detector matches commit
subjects and messages against ticket keys from the cached issues: GitHub numeric keys are matched as `#<number>`,
while other providers match the key literally (case-insensitive, with word boundaries).

```bash
smm issues detect commit-ticket-linkage --output json
```

Fetch both datasets first with `smm code fetch-commits` and `smm issues fetch`. The detector runs over all cached
commits and issues and reports the linked proportion, commits without tickets, commits per ticket, and the
matched commits. Only `--output` (`text` or `json`) applies; date, status, and label filters are not supported.

## Data storage

Fetched data is stored under the project data directory:

```
<store_data>/
└── <git_provider>_<owner_repo>/
  ├── Jira.csv                  # jira-csv export (user-provided)
  └── <issues_provider>/
    ├── issues.json
    └── comments.json
```

The default Jira layout is unchanged (`jira/issues.json`), so existing data needs no migration.
GitHub issues live under `github/`, and Jira CSV exports are cached under `jira-csv/`. Both are
independent of `git_provider`.

## Dashboard

The **Issues** tab at `http://localhost:3000/dashboard/issues` renders the cached issue data and the issue detectors:

- **Issue Summary**: the configured issue provider, the total issue count, and the issue breakdown by status.
- **Issue List**: the cached issue records with key, title, status, author, labels, and creation date. Issue titles link
  to the provider when a URL is known.
- **BDD Style Issues**, **Bug Ratio**, **Spike Proportion**, **Scope Updates**: each detector card shows the matched
  count, the share of issues (`matchPercent`), and the matched issues with the detector evidence.
- **Author Proportion**: the author shares with each author's ticket count and percentage.
- **Commit Ticket Linkage**: linked commits, linked percentage, matched commits, and commits per ticket.

The Issues tab is read-only and uses the data already cached by the CLI. Run `smm issues fetch` (and
`smm code fetch-commits` for commit ticket linkage) before opening the dashboard.

The tab uses the shared dashboard date range (`startDate`, `endDate`) for the issue count, the issue list, and the
date-based detectors. The `labelSelector` query parameter filters the detectors by label:

```text
http://localhost:3000/dashboard/issues?startDate=2026-01-01&endDate=2026-03-31&labelSelector=bug,backend
```

Saved filters support the `issues` section:

```bash
smm filters save "Q1 issues" --section issues --start-date 2026-01-01 --end-date 2026-03-31
smm filters list --section issues
```

Dashboard cards link their info popover to the same metric catalog entries used by the CLI, REST API, and MCP server.
See [Dashboard](./features/dashboard.md) for the shared dashboard filters and saved views.

## REST and MCP

REST, MCP and the issue detectors only read issues and comments already cached by the CLI. They never call the Jira,
GitHub or CSV provider, even when the requested date window or filters are not covered by cached records. Run
`smm issues fetch` first to update the cache.

- `GET /api/metrics/issues` returns `{ provider, totalIssues, issues }`.
- `GET /issues/detect?detector=bdd-style|author-proportion|spike-proportion|bug-ratio|scope-updates|commit-ticket-linkage` runs the issue detectors.
- MCP tool `smm_get_issue_metrics` uses the same configured provider.
- MCP tool `smm_detect_issues` runs the BDD-style, author-proportion, spike-proportion, bug-ratio, scope-updates, and commit-ticket-linkage detectors.
- Comments are cached by the CLI but are not exposed by REST or MCP yet.

## Limitations

- GitHub issue timeline events, milestones, projects and sub-issues are not fetched.
- Jira comment windows are resolved by first finding issues updated inside the window, then
  fetching each issue's comments.
- The `jira-csv` provider reads a snapshot. Replacing `Jira.csv` requires `smm issues fetch --force`,
  and CSV timestamps are interpreted in the project `timezone` (default `UTC`) because the export
  carries no timezone.
- Switching `issues_provider` requires a fresh fetch; issues and comments from different
  providers are stored in separate directories.

## Next steps

- Combine issue data with [change requests](./features/change-requests.md) and
  [pipelines](./features/pipelines.md) for delivery metrics.
- Inspect available metrics with `smm metrics list`.
