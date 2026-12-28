# Utility Tools

This section covers utility tools available in Software Metrics Machine that help with data management and processing.

## JSON merge

Merges JSON files from the current directory into a single output file.

```bash
smm tools json-merge [OPTIONS]
```

| Option           | Description                                  | Default        |
|------------------|----------------------------------------------|----------------|
| `--input GLOB`   | Input file pattern (glob)                    | `*.json`       |
| `--output FILE`  | Output file path                             | `merged.json`  |
| `--pretty`       | Pretty-print the output JSON                 | `false`        |

### Example

```bash
smm tools json-merge --input '*.json' --output merged.json --pretty
```

## SQLite stats

Inspects the SQLite data store and reports table sizes and payload distribution.

```bash
smm tools sqlite-stats [OPTIONS]
```

| Option            | Description                                                                                          | Default                 |
|-------------------|------------------------------------------------------------------------------------------------------|-------------------------|
| `--path PATH`     | Data directory or `smm.sqlite` file to inspect. A store root scans every `<project>/smm.sqlite` below it | Active project database |
| `--output FORMAT` | Output format (`text` or `json`)                                                                     | `text`                  |

The text report lists each table with its row count and payload size, plus a per-namespace breakdown for tables
that store namespaces. The JSON output returns `{ database, fileSizeBytes, tables }` for a single database and
`{ databases: [...] }` when the target contains multiple project databases.

### Examples

```bash
smm tools sqlite-stats
smm tools sqlite-stats --path /path/to/data-folder
smm tools sqlite-stats --path /path/to/data-folder --output json
```

## Health Check

`health-check` is its own top-level command group (not part of `smm tools`). It analyzes the quality and
completeness of your locally cached data, checking for missing datasets, stale data, invalid dates, and coverage
gaps across all providers.

```bash
smm health-check
```

| Option            | Description                                         | Example                 |
|-------------------|-----------------------------------------------------|-------------------------|
| Provider          | Filter by provider (all, github, jira, sonarqube)   | `--provider=jira`       |
| Max gap days      | Only report gaps larger than this many days         | `--max-gap-days=7`      |
| Output            | Output format (text or json)                        | `--output=json`         |

### Example

```bash
smm health-check --provider=github --max-gap-days=3 --output=text
```
