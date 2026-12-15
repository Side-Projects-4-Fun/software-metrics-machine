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
  formatTargetLabel,
  type TestExecutionResult,
  type TestStepStats,
  type TestStepsInput,
} from './test-steps';

export type { TestTarget, TestExecutionResult, TestStepsInput } from './test-steps';

export type FlakyTestInput = TestStepsInput;

const PASSING_CONCLUSION = 'success';
const FAILING_CONCLUSION = 'failure';

export interface RerunTransition {
  failedAttempt: number;
  passedAttempt: number;
}

export interface FlakyTestStep extends TestStepStats {
  flakeRate: number;
  rerunFlake: boolean;
  rerunTransition?: RerunTransition;
}

export class FlakyTestDetector implements Detector<FlakyTestStep, FlakyTestInput> {
  readonly id = 'pl-flaky-tests';
  readonly namespace = 'pl' as const;
  readonly description =
    'Test steps in the configured test jobs that pass in some runs and fail in others across pipeline history, including steps that failed and then passed on a rerun of the same commit.';

  detect(input: FlakyTestInput): DetectionReport<FlakyTestStep> {
    const minRuns = input.minRuns ?? DEFAULT_TEST_STEP_MIN_RUNS;
    const matched: Array<DetectionMatch<FlakyTestStep>> = [];
    const unmatched: FlakyTestStep[] = [];

    for (const stats of collectTestStepStats(input)) {
      if (stats.runs < minRuns) {
        continue;
      }

      const step = this.toFlakyStep(stats);
      const isFlaky = (step.successes > 0 && step.failures > 0) || step.rerunFlake;

      if (isFlaky) {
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
        rerunFlakySteps: matched.filter((match) => match.item.rerunFlake).length,
        stableSteps: unmatched.length,
        minRuns,
      },
    });
  }

  private toFlakyStep(stats: TestStepStats): FlakyTestStep {
    const rerunTransition = this.findRerunTransition(stats.history);

    return {
      ...stats,
      flakeRate: computeFailureRate(stats.failures, stats.runs),
      rerunFlake: rerunTransition !== undefined,
      rerunTransition,
    };
  }

  private findRerunTransition(history: TestExecutionResult[]): RerunTransition | undefined {
    const executionsByRun = new Map<string, TestExecutionResult[]>();

    for (const execution of history) {
      const runKey = execution.runId || `${execution.workflowPath}:${execution.runNumber}`;
      const executions = executionsByRun.get(runKey) ?? [];
      executions.push(execution);
      executionsByRun.set(runKey, executions);
    }

    for (const executions of executionsByRun.values()) {
      const sorted = [...executions].sort((left, right) => left.runAttempt - right.runAttempt);
      let failedAttempt: number | undefined;

      for (const execution of sorted) {
        if (execution.conclusion === FAILING_CONCLUSION) {
          failedAttempt ??= execution.runAttempt;
          continue;
        }

        if (execution.conclusion === PASSING_CONCLUSION && failedAttempt !== undefined) {
          return { failedAttempt, passedAttempt: execution.runAttempt };
        }
      }
    }

    return undefined;
  }

  private buildEvidence(step: FlakyTestStep): DetectionMatch<FlakyTestStep>['evidence'] {
    const description = step.rerunTransition
      ? `${formatTargetLabel(step.kind, step.jobName)} / ${step.stepName} failed on attempt ${step.rerunTransition.failedAttempt} then passed on attempt ${step.rerunTransition.passedAttempt} with the same commit`
      : describeStepFailure(step.jobName, step.stepName, step.failures, step.runs, step.kind);

    return {
      description,
      details: {
        flakeRate: step.flakeRate,
        rerunFlake: step.rerunFlake,
        rerunTransition: step.rerunTransition,
        successes: step.successes,
        failures: step.failures,
        runs: step.runs,
        outcomes: step.outcomes,
        runIds: step.history.map((entry) => entry.runId),
      },
    };
  }
}
