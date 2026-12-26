export const DETECTOR_IDS = [
  'cr-test-file-review-comments',
  'code-one-to-one-test-files',
  'issue-commit-ticket-linkage',
  'issue-author-proportion',
  'issue-bdd-style',
  'issue-bug-ratio',
  'issue-scope-updates',
  'issue-spike-proportion',
  'code-test-smells',
  'pl-flaky-tests',
  'pl-integration-test-executions',
  'pl-test-failure-rate',
  'pl-test-suite-duration',
  'pl-test-suite-continuity',
] as const;

export type DetectorId = (typeof DETECTOR_IDS)[number];

export const DETECTOR_ALIASES = {
  'author-proportion': 'issue-author-proportion',
  'bdd-style': 'issue-bdd-style',
  'bug-ratio': 'issue-bug-ratio',
  'commit-ticket-linkage': 'issue-commit-ticket-linkage',
  'flaky-tests': 'pl-flaky-tests',
  'integration-test-executions': 'pl-integration-test-executions',
  'one-to-one-test-files': 'code-one-to-one-test-files',
  'scope-updates': 'issue-scope-updates',
  'spike-proportion': 'issue-spike-proportion',
  'test-failure-rate': 'pl-test-failure-rate',
  'test-file-review-comments': 'cr-test-file-review-comments',
  'test-smells': 'code-test-smells',
  'test-suite-continuity': 'pl-test-suite-continuity',
  'test-suite-duration': 'pl-test-suite-duration',
} as const satisfies Record<string, DetectorId>;

export function isDetectorId(value: string): value is DetectorId {
  return (DETECTOR_IDS as readonly string[]).includes(value);
}

export function resolveDetectorId(value: string): DetectorId | undefined {
  if (isDetectorId(value)) {
    return value;
  }

  return (DETECTOR_ALIASES as Record<string, DetectorId>)[value];
}
