import type { TestSuiteContinuityDetectionReport } from '@/lib/metrics/test-detectors';

type ContinuitySummary = NonNullable<TestSuiteContinuityDetectionReport['summary']>;

export class TestSuiteContinuityBuilder {
  private data: TestSuiteContinuityDetectionReport = {
    detectorId: 'pl-test-suite-continuity',
    namespace: 'pl',
    total: 2,
    matchedCount: 1,
    unmatchedCount: 1,
    matchRate: 0.5,
    matchPercent: 50,
    matched: [
      {
        item: {
          workflowPath: '.github/workflows/ci.yml',
          jobName: 'test',
          kind: 'unit',
          runs: 3,
          runsWithJob: 3,
          runCoverage: 1,
          missingRuns: 0,
          hasRuns: true,
          isContinuous: true,
        },
        evidence: {
          description: 'unit (test) ran in 3 of 3 matching runs (100.00%)',
        },
      },
    ],
    unmatched: [
      {
        workflowPath: '.github/workflows/ci.yml',
        jobName: 'a11y',
        kind: 'accessibility',
        runs: 3,
        runsWithJob: 1,
        runCoverage: 0.33,
        missingRuns: 2,
        hasRuns: true,
        isContinuous: false,
      },
    ],
    summary: {
      totalTargets: 2,
      continuousTargets: 1,
      nonContinuousTargets: 1,
      targetsWithoutRuns: 0,
      totalWorkflowRuns: 3,
      minCoverage: 1,
    },
  };

  withSummary(overrides: Partial<ContinuitySummary>): this {
    this.data.summary = { ...this.data.summary!, ...overrides };
    return this;
  }

  withUnmatched(unmatched: TestSuiteContinuityDetectionReport['unmatched']): this {
    this.data.unmatched = unmatched.map((item) => ({ ...item }));
    return this;
  }

  withEmpty(): this {
    this.data = {
      ...this.data,
      total: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: Number.NaN,
      matchPercent: Number.NaN,
      matched: [],
      unmatched: [],
      summary: {
        totalTargets: 0,
        continuousTargets: 0,
        nonContinuousTargets: 0,
        targetsWithoutRuns: 0,
        totalWorkflowRuns: 0,
        minCoverage: 1,
      },
    };
    return this;
  }

  build(): TestSuiteContinuityDetectionReport {
    return {
      ...this.data,
      matched: this.data.matched.map((match) => ({
        ...match,
        item: { ...match.item },
        evidence: { ...match.evidence },
      })),
      unmatched: this.data.unmatched.map((item) => ({ ...item })),
      ...(this.data.summary ? { summary: { ...this.data.summary } } : {}),
    };
  }
}
