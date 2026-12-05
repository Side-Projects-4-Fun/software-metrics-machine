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

export type FlakyTestInput = TestStepsInput;

export interface FlakyTestStep extends TestStepStats {
  flakeRate: number;
}

export class FlakyTestDetector implements Detector<FlakyTestStep, FlakyTestInput> {
  readonly id = 'pl-flaky-tests';
  readonly namespace = 'pl' as const;
  readonly description =
    'Test steps in the configured test jobs that pass in some runs and fail in others across pipeline history.';

  detect(input: FlakyTestInput): DetectionReport<FlakyTestStep> {
    const minRuns = input.minRuns ?? DEFAULT_TEST_STEP_MIN_RUNS;
    const matched: Array<DetectionMatch<FlakyTestStep>> = [];
    const unmatched: FlakyTestStep[] = [];

    for (const stats of collectTestStepStats(input)) {
      if (stats.runs < minRuns) {
        continue;
      }

      const step = this.withFlakeRate(stats);

      if (step.successes > 0 && step.failures > 0) {
        matched.push({ item: step, evidence: this.buildEvidence(step) });
      } else {
        unmatched.push(step);
      }
    }

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: matched.length + unmatched.length,
      matched,
      unmatched,
      summary: {
        flakySteps: matched.length,
        stableSteps: unmatched.length,
        minRuns,
      },
    });
  }

  private withFlakeRate(stats: TestStepStats): FlakyTestStep {
    return {
      ...stats,
      flakeRate: computeFailureRate(stats.failures, stats.runs),
    };
  }

  private buildEvidence(step: FlakyTestStep): DetectionMatch<FlakyTestStep>['evidence'] {
    return {
      description: describeStepFailure(step.jobName, step.stepName, step.failures, step.runs),
      details: {
        flakeRate: step.flakeRate,
        successes: step.successes,
        failures: step.failures,
        runs: step.runs,
        outcomes: step.outcomes,
        runIds: step.history.map((entry) => entry.runId),
      },
    };
  }
}
