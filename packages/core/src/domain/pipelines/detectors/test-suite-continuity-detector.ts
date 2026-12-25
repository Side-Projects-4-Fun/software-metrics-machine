import {
  buildDetectionReport,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
} from '../../../detectors';
import type { TestTargetKind } from '../../../infrastructure/configuration';
import {
  collectTargetRuns,
  formatTargetLabel,
  type TestStepsInput,
  type TestTarget,
} from './test-steps';

export interface TestSuiteContinuityTarget {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  runs: number;
  runsWithJob: number;
  runCoverage: number;
  missingRuns: number;
  hasRuns: boolean;
  isContinuous: boolean;
}

export interface TestSuiteContinuityInput extends TestStepsInput {
  minCoverage?: number;
}

export interface TestSuiteContinuitySummary {
  totalTargets: number;
  continuousTargets: number;
  nonContinuousTargets: number;
  targetsWithoutRuns: number;
  totalWorkflowRuns: number;
  minCoverage: number;
}

const DEFAULT_MIN_COVERAGE = 1;

export class TestSuiteContinuityDetector implements Detector<
  TestSuiteContinuityTarget,
  TestSuiteContinuityInput
> {
  readonly id = 'pl-test-suite-continuity';
  readonly namespace = 'pl' as const;
  readonly description =
    'Configured test targets whose job runs continuously in matching pipeline runs.';

  detect(input: TestSuiteContinuityInput): DetectionReport<TestSuiteContinuityTarget> {
    const minCoverage = input.minCoverage ?? DEFAULT_MIN_COVERAGE;
    const targetRuns = collectTargetRuns(input);
    const items = input.targets.map((target) => this.toTarget(target, targetRuns, minCoverage));
    const matched = items
      .filter((item) => item.isContinuous)
      .map((item) => ({ item, evidence: this.buildEvidence(item) }));
    const unmatched = items.filter((item) => !item.isContinuous);
    const report = buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: items.length,
      matched,
      unmatched,
    });
    const workflowRuns = new Set(
      targetRuns.map(({ run }) => `${run.path}::${run.id}::${run.runAttempt}`)
    );

    return {
      ...report,
      summary: {
        totalTargets: items.length,
        continuousTargets: matched.length,
        nonContinuousTargets: unmatched.length,
        targetsWithoutRuns: items.filter((item) => !item.hasRuns).length,
        totalWorkflowRuns: workflowRuns.size,
        minCoverage,
      },
    };
  }

  private toTarget(
    target: TestTarget,
    targetRuns: ReturnType<typeof collectTargetRuns>,
    minCoverage: number
  ): TestSuiteContinuityTarget {
    const matchingRuns = targetRuns.filter((entry) => entry.target === target);
    const runs = matchingRuns.length;
    const runsWithJob = matchingRuns.filter(({ run }) =>
      (run.jobs ?? []).some((job) => job.name === target.job)
    ).length;
    const hasRuns = runs > 0;
    const runCoverage = hasRuns ? runsWithJob / runs : 0;

    return {
      workflowPath: target.pipeline,
      jobName: target.job,
      kind: target.kind,
      runs,
      runsWithJob,
      runCoverage,
      missingRuns: runs - runsWithJob,
      hasRuns,
      isContinuous: hasRuns && runCoverage >= minCoverage,
    };
  }

  private buildEvidence(
    item: TestSuiteContinuityTarget
  ): DetectionMatch<TestSuiteContinuityTarget>['evidence'] {
    return {
      description: `${formatTargetLabel(item.kind, item.jobName)} ran in ${item.runsWithJob} of ${item.runs} matching runs (${(item.runCoverage * 100).toFixed(2)}%)`,
      details: {
        workflowPath: item.workflowPath,
        jobName: item.jobName,
        kind: item.kind,
        runs: item.runs,
        runsWithJob: item.runsWithJob,
        runCoverage: item.runCoverage,
        missingRuns: item.missingRuns,
      },
    };
  }
}
