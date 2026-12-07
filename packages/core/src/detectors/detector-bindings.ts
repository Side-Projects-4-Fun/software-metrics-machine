export const DETECTOR_IDS = [
  'code-test-smells',
  'issue-author-proportion',
  'issue-bdd-style',
  'pl-flaky-tests',
  'pl-test-failure-rate',
  'pl-test-suite-duration',
] as const;

export type DetectorId = (typeof DETECTOR_IDS)[number];

export const DETECTOR_ALIASES = {
  'author-proportion': 'issue-author-proportion',
  'bdd-style': 'issue-bdd-style',
  'flaky-tests': 'pl-flaky-tests',
  'test-failure-rate': 'pl-test-failure-rate',
  'test-smells': 'code-test-smells',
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
