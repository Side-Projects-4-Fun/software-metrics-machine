---
outline: deep
---

# Requirements tracing

SMM ships six read-only issue detectors. Each one inspects the issues and commits you have already fetched and
returns a standardised detection report. This investigation walks through collecting the data the issue detectors
need and running all of them over a single window, so you can triage issue hygiene, backlog composition, and
ticket traceability in one pass.

| Detector                | Namespace | CLI command                                | Data required                                   |
|-------------------------|-----------|--------------------------------------------|-------------------------------------------------|
| `bdd-style`             | issue     | `smm issues detect bdd-style`              | `smm issues fetch`                              |
| `author-proportion`     | issue     | `smm issues detect author-proportion`      | `smm issues fetch`                              |
| `spike-proportion`      | issue     | `smm issues detect spike-proportion`       | `smm issues fetch`                              |
| `bug-ratio`             | issue     | `smm issues detect bug-ratio`              | `smm issues fetch`                              |
| `scope-updates`         | issue     | `smm issues detect scope-updates`          | `smm issues fetch`                              |
| `commit-ticket-linkage` | issue     | `smm issues detect commit-ticket-linkage`  | `smm issues fetch` + `smm code fetch-commits`   |

## Target project

The project used is [json-tool](https://github.com/marabesi/json-tool), an open-source TypeScript project with
GitHub issues and local git history — enough data to exercise every issue detector.

## Data collection

Every issue detector is read-only at analysis time: it reads cached issue and commit records produced by a fetch
command. Only the CLI writes, so run the commands below once before invoking the detectors. Issue and commit data
mined from repositories carries known quality caveats — missing authors, edited or deleted items — so treat the
detector output as a signal to investigate[^1]. The window used throughout this investigation is August 17 to
November 17, 2025.

### Fetch issues

Configure `issues_provider` to `github` in `smm_config.json` (see [Issue tracking](../issues.md)), then fetch the
issues created in the window:

```bash
smm issues fetch --start-date 2025-08-17 --end-date 2025-11-17
```

This feeds all six issue detectors, including `commit-ticket-linkage`, which needs the cached ticket keys.

### Fetch commits

`commit-ticket-linkage` matches commit messages against the ticket keys, so the raw commits must also be cached:

```bash
smm code fetch-commits --start-date 2025-08-17 --end-date 2025-11-17
```

The repository must be cloned locally and configured as `git_repository_location`.

## Analysis

With the data in place, run the detectors below. Every detector prints a human-readable summary by default and
the full report with `--output json`. All reports share the same envelope:

| Field            | Meaning                                                              |
|------------------|----------------------------------------------------------------------|
| `detectorId`     | Stable detector id, for example `issue-bdd-style`                    |
| `namespace`      | Always `issue` for these detectors                                   |
| `total`          | Number of items assessed                                             |
| `matchedCount`   | Number of items the detector flagged                                 |
| `unmatchedCount` | Number of items it did not flag                                      |
| `matchRate`      | `matchedCount / total` (`NaN` when `total` is zero)                  |
| `matchPercent`   | `matchRate` as a rounded percentage                                  |
| `matched`        | Flagged items, each with a human-readable `evidence.description`     |
| `unmatched`      | Items that did not match                                             |
| `summary`        | Detector-specific headline numbers                                   |

The `detector` query parameter and MCP argument accept the short alias (`bdd-style`, `author-proportion`,
`spike-proportion`, `bug-ratio`, `scope-updates`, `commit-ticket-linkage`) as well as the canonical id; the report's
`detectorId` is always the canonical id (`issue-bdd-style`, `issue-author-proportion`, `issue-spike-proportion`,
`issue-bug-ratio`, `issue-scope-updates`, `issue-commit-ticket-linkage`).

### BDD style

Classifies each issue by whether its text follows Given / When / Then style, case-insensitive. The description is
used first, falling back to the title. Use it to see how much of the backlog is written in a behaviour-oriented
form.

```bash
smm issues detect bdd-style --start-date 2025-08-17 --end-date 2025-11-17
```

Example output:

```text
=== BDD Style Issues ===

Assessed issues: 24
BDD issues: 5
Non-BDD issues: 19
BDD share: 20.83%

BDD issues:
- 101: Add checkout metrics

Non-BDD issues:
- 102: Fix login timeout
```

Shared options: `--start-date`, `--end-date`, `--status`, `--label` (comma-separated), `--output`. The `summary`
carries `bddIssues` and `nonBddIssues`.

### Author proportion

Groups the filtered issues by creator and reports each author's share of tickets. Issues without a creator are
grouped under `Unknown`.

```bash
smm issues detect author-proportion --start-date 2025-08-17 --end-date 2025-11-17
```

Example output:

```text
=== Ticket Author Proportion ===

Authors: 4
Tickets: 24
Unknown author tickets: 2
Top author: alice (45.83%)

Authors:
- alice: 11 tickets (45.83%)
- bob: 8 tickets (33.33%)
- carol: 3 tickets (12.50%)
- Unknown: 2 tickets (8.33%)
```

The same `--start-date`, `--end-date`, `--status`, `--label`, and `--output` options apply. The `summary` carries
`authors`, `totalTickets`, `unknownAuthorTickets`, `topAuthor`, and `topAuthorPercent`.

### Spike proportion

Flags issues whose **title** contains the word `spike` as a whole word, case-insensitive. The description is not
inspected.

```bash
smm issues detect spike-proportion --start-date 2025-08-17 --end-date 2025-11-17
```

Example output:

```text
=== Spike Ticket Proportion ===

Tickets: 24
Spike tickets: 2
Non-spike tickets: 22
Spike share: 8.33%

Spike tickets:
- 105: Spike: implement payment gateway
```

The same `--start-date`, `--end-date`, `--status`, `--label`, and `--output` options apply. The `summary` carries
`spikeTickets`, `nonSpikeTickets`, and `totalTickets`.

### Bug ratio

Flags issues whose **title** contains `bug` as a whole word (case-insensitive, singular or plural), or that carry a
`bug` label (case-insensitive exact match). The description is not inspected.

```bash
smm issues detect bug-ratio --start-date 2025-08-17 --end-date 2025-11-17
```

`matchPercent` is the percentage of assessed tickets classified as bugs, and the `summary` carries `bugTickets`,
`nonBugTickets`, and `totalTickets`. Use `--output json` for the full report with matched tickets and their
evidence.

### Scope updates

Compares each ticket's `updatedAt` with its `createdAt`. Tickets with `updatedAt` strictly later than `createdAt`
are reported as updated after creation; missing or invalid timestamps are counted as unknown update status.

```bash
smm issues detect scope-updates --start-date 2025-08-17 --end-date 2025-11-17
```

`matchPercent` is the share of assessed tickets updated after creation, and the `summary` carries `totalTickets`,
`ticketsUpdatedAfterCreation`, `ticketsNotUpdatedAfterCreation`, and `unknownUpdateStatusTickets`. Use
`--output json` for the full report with matched tickets and their evidence.

### Commit ticket linkage

Checks how many cached commits reference a cached ticket. Commit subjects and messages are matched against every
issue key: GitHub numeric keys match as `#<number>`, while other providers match the key literally (case-insensitive,
word-boundary aware). Linking commits to issues is the foundation for per-ticket change analysis[^2].

```bash
smm issues detect commit-ticket-linkage
```

Example output:

```text
=== Commit Ticket Linkage ===

Commits analyzed: 120
Commits referencing tickets: 48
Commits without tickets: 72
Linked proportion: 40.00%

Commits per ticket:
- 101: 6
- 105: 2

Commits referencing tickets:
- aaa111 [101]
```

The `summary` carries `totalCommits`, `linkedCommits`, `unlinkedCommits`, `linkedPercent`, `ticketLinkCounts`,
and `linkedTickets`. Only `--output` (`text` or `json`) applies — date, status, and label filters are not supported
because the detector runs over all cached commits and issues.

### Reading the results together

Each detector answers one question. Combining the six gives you a picture of issue hygiene, backlog composition,
and traceability.

#### Issue detector signals

| Detector                | Signal                                                 | What it means                                                                    | Action                                                             |
|-------------------------|--------------------------------------------------------|----------------------------------------------------------------------------------|--------------------------------------------------------------------|
| `bdd-style`             | BDD share stable or rising over time                   | Issues describe observable behaviour before implementation                       | Keep it; use the share as an onboarding metric for issue writers   |
| `bdd-style`             | BDD share low                                          | Issues describe solutions rather than behaviour                                  | Adopt a Given/When/Then template only where the team wants BDD     |
| `spike-proportion`      | Spike share above ~10%                                 | A large part of the backlog is exploration                                       | Timebox spikes and make each one produce a follow-up issue         |
| `bug-ratio`             | Bug ratio high                                         | A large share of tracked tickets are bug reports                                 | Review bug intake and label usage; separate defects from planned work |
| `scope-updates`         | Updated share high                                     | Tickets are frequently touched after creation                                    | Inspect whether updates reflect legitimate discovery or frequent rework |
| `author-proportion`     | One author above 50% of tickets                        | Ticket creation is concentrated — a planning bottleneck if that person leaves    | Rotate who grooms and files issues                                 |
| `author-proportion`     | Many `Unknown` authors                                 | Issue provider does not expose creators or issues were imported                  | Check the `issues_provider` configuration and import path          |
| `commit-ticket-linkage` | Linked proportion low (for example under 50%)         | Commits rarely reference tickets; traceability is weak                           | Enforce a commit message convention such as `#<ticket> <summary>`  |
| `commit-ticket-linkage` | Linked proportion high                                | Commits and tickets are traceable end to end                                     | Keep it; the linkage enables per-ticket churn and review context   |

#### Cross-detector combinations

| Combination                                       | Interpretation                                                         | Next step                                                                 |
|---------------------------------------------------|------------------------------------------------------------------------|---------------------------------------------------------------------------|
| Low commit-ticket linkage with many spike tickets | Exploratory work is neither tracked in commits nor linked to tickets   | Capture spike outcomes as tickets so the linkage can follow them          |
| Low BDD share and low linkage                     | Issues and commits are disconnected from behaviour                     | Start with the commit convention; it is cheaper than rewriting issues     |
| High spike share and low BDD share                | Much of the backlog is open-ended exploration with no behavioural spec | Timebox spikes and require a Given/When/Then summary in their outcomes    |
| Many `Unknown` authors with skewed proportions    | Author data is incomplete, so the proportion is unreliable             | Fix the `issues_provider` setup before acting on ownership signals        |

#### Quick decision checklist

After running the detectors above, walk through these five questions with the combined data:

1. **Is commit-ticket linkage below half of commits?** → Introduce a commit message convention and re-run
   `commit-ticket-linkage`.
2. **Is one author creating most tickets?** → Treat it as a planning bottleneck, not a performance win; rotate who
   files and grooms issues.
3. **Is the spike share growing?** → Check that each spike has an owner, a timebox, and a follow-up ticket.
4. **Does a low BDD share matter for this team?** → BDD style is a signal only if the team intends to write
   behaviour-oriented issues; otherwise ignore it.
5. **Are any authors listed as `Unknown`?** → Check `issues_provider` and the import path before trusting the
   proportion — incomplete author data skews every share.

## References

[^1]: Kalliamvakou, E., Gousios, G., Blincoe, K., Singer, L., German, D. M., & Damian, D. (2014). The promises and perils of mining GitHub. *Proceedings of the 11th Working Conference on Mining Software Repositories (MSR)*, 92–101. ACM. — GitHub data carries quality caveats such as missing authors and edited or deleted items that affect mining results.

[^2]: Fischer, M., Pinzger, M., & Gall, H. (2003). Populating a release history database from version control and bug tracking systems. *Proceedings of the 2003 International Conference on Software Maintenance (ICSM)*, 23–32. IEEE. — Establishes linking issue reports to version-control changes as the basis for release and per-ticket analysis.

## Dashboard

The issue detectors have no dashboard card yet; run them from the CLI, the REST API, or the MCP server.

| Surface | Issue detectors                     |
|---------|-------------------------------------|
| REST    | `GET /issues/detect?detector=...`   |
| MCP     | `smm_detect_issues`                 |

The REST endpoint and the MCP tool accept the short detector alias (`bdd-style`, `author-proportion`,
`spike-proportion`, `bug-ratio`, `scope-updates`, `commit-ticket-linkage`) and default to `bdd-style`. The REST
endpoint also accepts `start_date`, `end_date`, `status`, and `labels` (comma-separated); the date, status, and label
filters apply to `bdd-style`, `author-proportion`, `spike-proportion`, `bug-ratio`, and `scope-updates`, while
`commit-ticket-linkage` runs over all cached commits and issues. REST and MCP read cached data only — they never
fetch or re-run a detector. See
[Issue tracking](../issues.md) for the full option tables and
[Dashboard](../features/dashboard.md) for shared filter, timezone, and saved-view behavior.
