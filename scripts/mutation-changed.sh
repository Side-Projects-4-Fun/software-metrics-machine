#!/usr/bin/env bash
set -euo pipefail

PACKAGE_PATH="${1:?Usage: mutation-changed.sh <package-path> <filter>}"
FILTER="${2:?Usage: mutation-changed.sh <package-path> <filter>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

run_full() {
  echo "::notice::Running full mutation testing for ${FILTER}."
  pnpm exec turbo run test:mutation --filter="${FILTER}"
}

if [ "${STRYKER_FULL:-0}" = "1" ] || [ -z "${BASE_REF:-}" ]; then
  run_full
  exit 0
fi

if ! git rev-parse --verify --quiet "${BASE_REF}^{commit}" >/dev/null; then
  echo "::warning::Base ref '${BASE_REF}' is not a reachable commit; running full mutation testing."
  run_full
  exit 0
fi

# The package's stryker.config.mjs defines the mutable surface, including
# entry points and wiring that no test imports. Files outside that surface are
# dropped here instead of being handed to Stryker, which would abort the run
# with "No tests were executed".
MUTATE="$(node "${SCRIPT_DIR}/mutation-file-list.mjs" "${PACKAGE_PATH}" "${BASE_REF}" | paste -sd, -)"

if [ -z "${MUTATE}" ]; then
  echo "::notice::No mutable source changes in ${FILTER}; skipping mutation testing."
  exit 0
fi

echo "::notice::Mutating only changed source files for ${FILTER}."
echo "Changed source files: ${MUTATE}"

# Build only this workspace's dependencies so cross-package imports resolve,
# then scope Stryker to the files this change actually touched.
pnpm exec turbo run build --filter="${FILTER}^..."

set +e
STRYKER_OUTPUT="$(pnpm --filter "${FILTER}" exec stryker run --mutate "${MUTATE}" 2>&1)"
STRYKER_STATUS=$?
set -e

printf '%s\n' "${STRYKER_OUTPUT}"

if [ "${STRYKER_STATUS}" -eq 0 ]; then
  exit 0
fi

if printf '%s' "${STRYKER_OUTPUT}" | grep -q "No tests were executed"; then
  echo "::warning::No test touches the changed files (${MUTATE}) in ${FILTER}; skipping mutation testing."
  exit 0
fi

exit "${STRYKER_STATUS}"
