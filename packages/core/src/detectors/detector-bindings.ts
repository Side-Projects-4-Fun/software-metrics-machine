export const DETECTOR_IDS = ['issue-bdd-style', 'pl-flaky-tests', 'pl-test-failure-rate'] as const;

export type DetectorId = (typeof DETECTOR_IDS)[number];

export function isDetectorId(value: string): value is DetectorId {
  return (DETECTOR_IDS as readonly string[]).includes(value);
}
