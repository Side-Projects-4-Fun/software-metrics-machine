import {
  buildDetectionReport,
  type Detector,
  type DetectionMatch,
  type DetectionReport,
} from '../../../detectors';
import {
  collectTestStepStats,
  computeFailureRate,
  DEFAULT_TEST_STEP_MIN_RUNS,
  describeStepFailure,
  type TestStepStats,
  type TestStepsInput,
} from './test-steps';

export type { TestTarget, TestExecutionResult, TestStepsInput } from './test-steps';

export interface TestFailureRateStep extends TestStepStats {
  failureRate: number;
}

export interface TestFailureRateInput extends TestStepsInput {
  minFailureRate?: number;
}

const DEFAULT_MIN_FAILURE_RATE = 0;

export class TestFailureRateDetector implements Detector<
  TestFailureRateStep,
  TestFailureRateInput
> {
  readonly id = 'pl-test-failure-rate';
  readonly namespace = 'pl' as const;
  readonly description =
    'Failure rate of test steps in the configured test jobs across pipeline history.';

  detect(input: TestFailureRateInput): DetectionReport<TestFailureRateStep> {
    const minRuns = input.minRuns ?? DEFAULT_TEST_STEP_MIN_RUNS;
    const minFailureRate = input.minFailureRate ?? DEFAULT_MIN_FAILURE_RATE;
    const assessed = collectTestStepStats(input)
      .filter((stats) => stats.runs >= minRuns)
      .map((stats) => this.withFailureRate(stats));
    const matched = assessed.filter((step) => this.isFailing(step, minFailureRate));
    const unmatched = assessed.filter((step) => !this.isFailing(step, minFailureRate));
    const totalRuns = assessed.reduce((sum, step) => sum + step.runs, 0);
    const totalFailures = assessed.reduce((sum, step) => sum + step.failures, 0);

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: assessed.length,
      matched: matched.map((step) => ({ item: step, evidence: this.buildEvidence(step) })),
      unmatched,
      summary: {
        overallFailureRate: totalRuns === 0 ? Number.NaN : totalFailures / totalRuns,
        totalRuns,
        totalFailures,
        failingSteps: matched.length,
        passingSteps: unmatched.length,
        minRuns,
        minFailureRate,
      },
    });
  }

  private withFailureRate(stats: TestStepStats): TestFailureRateStep {
    return {
      ...stats,
      failureRate: computeFailureRate(stats.failures, stats.runs),
    };
  }

  private isFailing(step: TestFailureRateStep, minFailureRate: number): boolean {
    return step.failures > 0 && step.failureRate >= minFailureRate;
  }

  private buildEvidence(
    step: TestFailureRateStep
  ): DetectionMatch<TestFailureRateStep>['evidence'] {
    return {
      description: describeStepFailure(
        step.jobName,
        step.stepName,
        step.failures,
        step.runs,
        step.kind
      ),
      details: {
        failureRate: step.failureRate,
        successes: step.successes,
        failures: step.failures,
        runs: step.runs,
        outcomes: step.outcomes,
        runIds: step.history.map((entry) => entry.runId),
      },
    };
  }
}
