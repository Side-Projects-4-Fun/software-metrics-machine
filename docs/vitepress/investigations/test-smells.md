---
outline: deep
---

# Test smells analysis

Test smells are symptoms in test code — assertions without context, fixed sleeps, disabled tests — that make a
suite brittle, slow to understand, and hard to trust. This investigation walks through data collection and
analysis of test smells using Software Metrics Machine, so you can find the smelliest parts of a test suite,
prioritize refactoring, and track improvement over time.

## Target project

The project used is [json-tool](https://github.com/marabesi/json-tool), an open-source TypeScript project with a
Jest test suite that provides enough test code for a realistic test-smell assessment.

## Data collection

Test smells are not fetched from a git provider. Detection reads the test files in the local repository and
sends them to [AromaDr](https://github.com/publiosilva/aromadr), a language-independent test-smell analyzer. The
repository must be cloned locally and configured as `git_repository_location` in `smm_config.json` (see
[Project management](../project.md)). Detection persists its results in the data directory, and only the CLI
writes this analysis — the REST API and the MCP server read the persisted result.

### Start AromaDr and analyze the test suite

One command starts the AromaDr container, waits for it to become ready, analyzes the test suite, and persists the
result:

```bash
smm code test-smells run --language typescript --framework jest
```

By default SMM uses the `publioblenilio/aromadr` container on port `3000`. Use `--container-name`,
`--container-image`, and `--port` to customize the container.

To connect to an AromaDr instance you started yourself (or a remote one), start it manually and point SMM at it
with `aromadr_url` in `smm_config.json` (default `http://localhost:3000`; see
[Configuration](../features/configuration.md)):

```bash
docker run --rm -it -p 3000:3000 publioblenilio/aromadr
```

Then fetch and persist the analysis:

```bash
smm code detect test-smells --language typescript --framework jest --refresh
```

`--refresh` re-runs detection against the local test files. Without it, `smm code detect test-smells` reuses the
cached analysis when one exists.

### Setting the analysis scope

Detection walks the repository for test files of every supported language and skips common build and dependency
directories such as `node_modules`, `dist`, `build`, `coverage`, `target`, and `vendor`. Supported targets:

| Language   | Frameworks           | Discovered test files                                                     |
|------------|----------------------|---------------------------------------------------------------------------|
| typescript | jest                 | Files under `__tests__/`, `tests/`, `test/`, `spec/`, or `*.test.*` / `*.spec.*` |
| javascript | jest                 | Files under `__tests__/`, `tests/`, `test/`, `spec/`, or `*.test.*` / `*.spec.*` |
| java       | junit                | Files under `src/test/` or `*Test.java`, `*Tests.java`, `*IT.java`        |
| python     | pytest, unittest     | Files named `test_*.py` or `*_test.py`                                    |
| csharp     | xunit                | Files under `Tests/` / `Specs/`, or `*Test.cs`, `*Tests.cs`, `*Spec.cs`, `*Specs.cs` |

Narrow the suite with `--include` and `--ignore`. Patterns are comma-separated and repository-relative; plain
text performs a substring match and glob-like patterns (`*`, `**`, `?`) are supported. If a pattern has no `/`,
matching is applied to the file name:

```bash
smm code detect test-smells \
  --include "src/**" \
  --ignore "src/legacy/**,**/__mocks__/**" \
  --limit 100 \
  --refresh
```

`--limit` caps the number of analyzed test files (default `500`). The same scope options are available on
`smm code test-smells run`.

## Analysis

With the analysis persisted, run the commands below. They read the stored analysis — pass `--refresh` to re-run
detection against the local test files.

### Test smells summary

A high-level snapshot gives you the total smell count, how many tests are affected, and the smells-per-test ratio
for the analyzed suite.

```bash
smm code detect test-smells
```

Example output:

```text
=== Test Smells ===

Files analyzed: 28
Failed files: 0
Tests analyzed: 164
Tests with smells: 21
Test smells: 35
Smells per test: 0.21

Smells by type:
- AssertionRoulette: 12
- MagicNumberTest: 9
- SleepyTest: 5
- ConditionalTestLogic: 4
- IgnoredTest: 3
- UnknownTest: 2

Tests with smells:
- src/app.spec.ts: renders formatted JSON [AssertionRoulette, MagicNumberTest]
- src/components/Editor.spec.tsx: copies JSON to clipboard [SleepyTest]
```

`Smells per test` is the total smell count divided by the number of analyzed tests — a single number you can
compare across periods and repositories. Test smells are a long-standing refactoring target[^1] and are
associated with test code that is harder to understand and maintain[^2]; in practice, a small set of smell
types accounts for most occurrences[^3]. `Files analyzed` minus `Failed files` is the number of files AromaDr
actually parsed; files that cannot be parsed are recorded as failed instead of stopping the run.

Add `--output json` to get the full report, including `summary.topSmell` and the `matched` and `unmatched`
lists. The same number is the `code-test-smells` metric in the
[metric catalog](../features/metric-catalog.md).

### Smells by type

The per-type breakdown shows which habit dominates the suite. AromaDr applies ten rule-based smells[^4][^5],
reported in camelCase identifiers:

| Smell                    | What it flags                                          | Typical fix                                              |
|--------------------------|--------------------------------------------------------|----------------------------------------------------------|
| `AssertionRoulette`      | Multiple assertions without a message to tell them apart | Add assertion messages or split into focused tests    |
| `ConditionalTestLogic`   | `if`, `switch`, or loops inside a test                  | Split into separate cases or parameterize the test       |
| `DuplicateAssert`        | The same assertion repeated in a test                   | Keep the assertion that proves the behavior              |
| `EmptyTest`              | A test with no assertion                                | Assert the expected behavior or delete the test          |
| `ExceptionHandling`      | `try` / `catch` blocks inside a test                     | Use the framework's exception assertion                  |
| `IgnoredTest`            | Skipped or disabled tests                               | Fix and re-enable, or remove dead tests                  |
| `MagicNumberTest`        | Unexplained numeric literals                            | Extract a named constant or builder                      |
| `RedundantPrint`         | Debug output left in tests                              | Remove it; rely on assertion failures for diagnostics    |
| `SleepyTest`             | Fixed sleeps and timeouts                               | Wait on a condition or event instead                     |
| `UnknownTest`            | A test body with no recognizable assertion              | Make the expectation explicit                            |

A single smell type concentrated in a few tests is usually a local problem. The same smell spread across many
tests is a convention gap — fixing it with a shared helper, builder, or lint rule pays off across the suite.

### Tests with smells

The `matched` list in the JSON report carries each affected test with the file path, suite name, test name, the
test's line range, and every smell occurrence with its own line and column range:

```bash
smm code detect test-smells --output json
```

Use the line ranges to open each file directly at the offending assertion or loop instead of re-reading the test
to find it. Tests without smells are listed under `unmatched`, so you can confirm coverage of a file you just
rewrote.

### Scoping a single language or framework

When a repository mixes languages or test frameworks, filter both the cached read and a fresh detection:

```bash
smm code detect test-smells --language typescript --framework jest --refresh
```

The language and framework filters apply when reading the persisted analysis too, so `--language typescript`
without `--refresh` reports only the TypeScript entries from the stored run. Supported languages are `csharp`,
`java`, `javascript`, `typescript`, and `python`; supported frameworks are `xunit`, `junit`, `jest`, `pytest`,
and `unittest`.

### Reading the results together

Running the summary in isolation gives you a number. Connecting it with the type breakdown and the affected tests
gives you a refactoring plan.

#### Smell count vs tests affected

| Smells per test | Tests affected      | What it means                                   | Action                                                                 |
|-----------------|---------------------|-------------------------------------------------|------------------------------------------------------------------------|
| Low             | Few tests           | Isolated smells in a mostly healthy suite       | Fix them during the next change to those tests                         |
| Low             | Many tests          | One systematic habit repeated across the suite  | Fix the pattern once with a helper, constant, or builder              |
| High            | Few tests           | A few deeply problematic tests                  | Rewrite those tests first; they carry most of the risk                 |
| High            | Many tests          | Test quality is a suite-wide convention problem | Introduce test conventions and lint rules, then track the ratio        |

#### Dominant smell vs likely root cause

| Dominant smell                        | Likely cause                                     | Action                                                          |
|---------------------------------------|--------------------------------------------------|-----------------------------------------------------------------|
| `AssertionRoulette` / `UnknownTest`   | Tests assert too much or nothing explicit        | One behavior per test; add descriptive assertion messages       |
| `MagicNumberTest`                     | Fixtures and expectations built inline           | Extract named constants and test-data builders                  |
| `SleepyTest`                          | Asynchronous waits implemented as fixed sleeps   | Wait on events, conditions, or framework async helpers          |
| `IgnoredTest` / `EmptyTest`           | Disabled or scaffolded tests left behind         | Re-enable with a fix or delete; skipped tests give false confidence |
| `ConditionalTestLogic`                | A test branching to cover several cases          | Split into separate test cases or parameterize                  |
| `RedundantPrint`                      | Debug output left in place                       | Remove it and let assertion failures carry the diagnostics      |
| `ExceptionHandling`                   | Manual `try` / `catch` around assertions          | Use the framework's built-in exception assertion                |
| `DuplicateAssert`                     | Copy-paste assertions                            | Keep one assertion per behavior or move it into a helper        |

#### Quick decision checklist

After running the commands above, walk through these five questions with the combined data:

1. **Is `Smells per test` above your baseline?** → Run `--refresh` to confirm against the current test files,
   then check which type grew.
2. **Is one smell type more than half of the total?** → Fix the convention gap first; it removes the most
   occurrences per change.
3. **Are smells concentrated in a few tests?** → Rewrite those tests first; split or parameterize the
   conditional logic.
4. **Are `IgnoredTest` or `EmptyTest` present?** → Re-enable or delete them; disabled tests hide missing
   coverage.
5. **Are `Failed files` above zero?** → Inspect the files AromaDr could not parse before trusting the ratio —
   they are absent from every other number.

## References

[^1]: Van Deursen, A., Moonen, L., van den Bergh, A., & Kok, G. (2001). Refactoring test code. *Proceedings of the 2nd International Conference on Extreme Programming and Flexible Processes in Software Engineering (XP2001)*, 92–95. — Original catalogue of test smells, including Assertion Roulette, Eager Test, and Sleepy Test.

[^2]: Bavota, G., Qusef, A., Oliveto, R., De Lucia, A., & Binkley, D. (2015). Are test smells really harmful? An empirical study. *Empirical Software Engineering*, 20(4), 1052–1094. Springer. — Test smells correlate with more complex, harder-to-maintain test code.

[^3]: Peruma, A., Almalki, K. J. S., Newman, C. D., Mkaouer, M. W., Ouni, A., & Palomba, F. (2019). On the distribution of test smells in open source Android applications: an exploratory study. *Proceedings of the 29th Annual International Conference on Computer Science and Software Engineering (CASCON)*, 193–202. ACM. — Test smells are widespread and dominated by a small set of smell types.

[^4]: Peruma, A., Almalki, K. J. S., Newman, C. D., Mkaouer, M. W., Ouni, A., & Palomba, F. (2020). tsDetect: an open source test smells detection tool. *Proceedings of the 28th ACM Joint Meeting on European Software Engineering Conference and Symposium on the Foundations of Software Engineering (ESEC/FSE)*, 1650–1654. ACM. — Reference for the language-agnostic detection model used by AromaDr.

[^5]: AromaDr — language-independent test-smell analyzer. [https://github.com/publiosilva/aromadr](https://github.com/publiosilva/aromadr). — The external analysis engine SMM integrates for test-smell detection.

## Dashboard

The same analysis is available in the Source Code dashboard tab. After running detection once with the CLI,
start the dashboard:

```bash
smm dashboard serve
```

Then open `http://localhost:3000/dashboard/source-code`. The tab shows the **Test Smells** card with:

- Total smell count, tests with smells out of tests analyzed, smells per test, and files analyzed.
- A warning when any test file could not be analyzed (`failedFiles`).
- A table of smells by type with occurrence counts.
- A table of tests with smells showing the file, test name, suite, and the smell chips for each test.

The card reads the persisted analysis through `GET /code/detect` — it never triggers a re-analysis. The REST
endpoint and the MCP tool `smm_detect_code` accept the detector name `test-smells` and optional `language` and
`framework` filters. See [Source code](../features/code.md#test-smells) for the full option list and
[Dashboard](../features/dashboard.md) for shared filter, timezone, and saved-view behavior.
