---
name: update-vitepress-docs
description: 'VitePress documentation workflow for Software Metrics Machine docs under internal-docs/vitepress. Use when creating, updating, reviewing, or restyling SMM documentation pages, especially feature docs that must keep CLI terminal examples and dashboard views/screenshots in sync. Covers Markdown style, VitePress tabs, command examples, dashboard screenshots, sidebar links, and docs validation. USE FOR: internal-docs/vitepress, VitePress docs, documentation style, CLI docs, dashboard docs, screenshots, feature pages. DO NOT USE FOR: application code changes unless needed to verify documented behavior.'
---

# Update VitePress Docs

## Scope

Use this skill for documentation changes under `internal-docs/vitepress`. The docs should teach the same feature from two angles:

- CLI: how the behavior looks from the terminal, with copyable `smm` commands and realistic output or option context.
- Dashboard: how the same behavior appears in the web UI, with route names, filter behavior, and screenshots when a visual exists.

Keep pages practical and user-facing. Prefer concrete workflows, exact commands, stable screenshots, and short explanations over broad marketing copy.

Documentation edits are content-only changes. Do not use TDD or add Vitest/Jest tests to pin prose, screenshots, citation metadata, or page copy. Update the content directly and validate it with source inspection plus the docs build/checks.

## Documentation Map

- `internal-docs/vitepress/features/*.md`: dashboard feature pages and metric pages. These usually need CLI/dashboard parity.
- `internal-docs/vitepress/github/*.md`, `internal-docs/vitepress/codemaat/*.md`, provider pages: data collection and integration flows. Keep CLI commands explicit and link to feature/dashboard pages for visualization.
- `internal-docs/vitepress/tools/*.md`: utility command docs.
- `internal-docs/vitepress/features/dashboard.md`: shared dashboard behavior, filters, saved views, date/timezone behavior, and URL format.
- `internal-docs/vitepress/public/dashboard/**`: dashboard screenshots used by feature pages.
- `internal-docs/vitepress/.vitepress/config.mts`: sidebar and navigation. Update it when adding or moving pages.

## Workflow

1. Inspect nearby docs before editing. Match the closest feature/provider page instead of inventing a new structure.
2. Identify whether the change affects CLI, dashboard, or both. If both surfaces exist, document both in the same feature section.
3. Verify command names and flags from source code or existing tests before writing examples.
4. Verify dashboard routes, filters, screenshot paths, and terminology from the webapp or existing docs.
5. Update sidebar links in `internal-docs/vitepress/.vitepress/config.mts` when adding or renaming pages.
6. Run the docs build as the final, mandatory step after every change (see [Validation](#validation)). This catches frontmatter errors, broken links, and malformed tabs before they reach CI.

## Page Style

- Use sentence-case headings after the page title, except product names and command names.
- Keep introductions short: one paragraph that says what the page helps the reader do.
- Use active voice and concrete nouns. Prefer "Run `smm change-requests fetch`" over "The command can be executed".
- Use `Software Metrics Machine` or `SMM` consistently; use `smm` only for the CLI binary.
- Do not over-explain obvious Markdown, UI controls, or command syntax.
- Prefer stable examples with fixed dates, repository names, and project names.
- Wrap commands in fenced `bash` blocks. Wrap dashboard URLs and API query examples in `text` blocks when they are not shell commands.
- Use tables for option references only when the options are central to the page. Keep wide tables concise.
- Link to shared dashboard behavior with `[Dashboard](./dashboard.md)` from feature pages or the correct relative path from other folders.

## CLI and dashboard parity

For feature pages, keep each metric or workflow section synchronized:

1. Name the user task or metric.
2. Explain where it appears in the dashboard tab.
3. Show the dashboard screenshot when one exists.
4. Show the equivalent CLI command.
5. Document shared filters once, then reference them from each metric section.

Use VitePress tabs when a section naturally compares visual and terminal usage. **Always use the `==` title syntax inside `:::tabs` — never use the `::::tabs` / `:::tab` nesting pattern.**

````markdown
:::tabs key:cli
== Dashboard
![Readable dashboard alt text](/dashboard/path/to-screenshot.png)

The dashboard card appears in the Feature tab and uses the shared date filters.

== CLI

```bash
smm feature command --start-date 2026-01-01 --end-date 2026-01-31
```
````

:::

````

### Tab rules (mandatory)

- **Open with `:::tabs key:cli` (3 colons)** and close with `:::` (3 colons). Never use `::::tabs` (4 colons) or `::::` closers.
- **Use `== Title` for inner tab panes.** Never use `:::tab Title` or `:::tab` directives.
- Do not mix `::::tabs` / `:::tab` with `:::tabs` / `== Title` in the same file. Every `:::tabs` block must use the `==` syntax throughout.
- The `key:cli` attribute synchronizes tab selection across blocks on the same page — always include it.
- No blank `:::` (3 colons) lines inside the block — the inner panes are delimited by `==` headings, not by closing `:::` directives.
- Verify with `rg ':::tab '` and `rg '::::tabs'` that no wrong patterns remain in any `.md` file under `internal-docs/vitepress/`.

When no screenshot exists, still describe the dashboard location and route. Do not invent screenshots or image paths.

## Dashboard Screenshot Rules

- Store dashboard screenshots under `internal-docs/vitepress/public/dashboard/**`.
- Reference screenshots with root-relative paths such as `/dashboard/pipelines/runs_in_minutes.png`.
- Use alt text that names the chart or page, not generic text like "screenshot".
- Keep screenshot names stable and descriptive with lowercase words separated by underscores or hyphens, following nearby files.
- If a documented dashboard state depends on filters, mention the relevant filters near the screenshot.

## CLI Example Rules

- Prefer command examples that can be copied as-is.
- Include `--project` when the example depends on a named repository or multi-project setup.
- Include `--start-date`, `--end-date`, and timezone context when date boundaries matter.
- Keep long commands readable with backslash line continuations.
- Do not document flags from memory. Confirm command names and options from CLI source, tests, or existing docs first.
- If showing output, keep it short and stable. Avoid transient IDs, local absolute paths, and machine-specific timings.

## Validation

Always finish by running the VitePress build — it is the authoritative check and catches YAML frontmatter errors (e.g. a missing closing `---`), broken relative links, bad image paths, and invalid VitePress tabs/sidebar config. Do not skip it, even for small edits.

Common docs commands:

```bash
cd internal-docs/vitepress
pnpm run docs:build
````

If dependencies are missing or the build cannot run because network access is required, report that clearly and state which files were checked manually.

Use the smallest additional validation that covers the change:

- Markdown-only edits: inspect rendered-sensitive syntax manually, especially tabs, fenced code blocks, tables, and links.
- New or moved pages: verify `internal-docs/vitepress/.vitepress/config.mts` sidebar entries.
- **Tab pattern audit**: after any change that adds or modifies VitePress tabs, verify no wrong patterns exist:

```bash
rg ':::tab ' internal-docs/vitepress/          # must return nothing
rg '::::tabs' internal-docs/vitepress/         # must return nothing
rg '^:::$' internal-docs/vitepress/ | wc -l   # must equal the count of ':::tabs key:cli' lines
```
