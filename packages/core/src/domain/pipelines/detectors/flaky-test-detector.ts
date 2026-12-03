import type { PipelineRun } from '../pipeline-types';
import {
  buildDetectionReport,
  type Detector,
  type DetectionMatch,
  type DetectionReport,
} from '../../../detectors';

export interface TestTarget {
  pipeline: string;
  job: string;
}

export interface TestExecutionResult {
  workflowPath: string;
  jobName: string;
  stepName: string;
  conclusion: string;
  runId: string;
  runNumber: number;
  runAttempt: number;
  completedAt?: string;
}

export interface FlakyTestStep {
  workflowPath: string;
  jobName: string;
  stepName: string;
  runs: number;
  successes: number;
  failures: number;
  flakeRate: number;
  outcomes: string[];
  history: TestExecutionResult[];
}

export interface FlakyTestInput {
  targets: TestTarget[];
  runs: PipelineRun[];
  minRuns?: number;
  startDate?: string;
  endDate?: string;
}

const SUCCESS = 'success';
const FAILURE = 'failure';
const DEFAULT_MIN_RUNS = 2;

export class FlakyTestDetector implements Detector<FlakyTestStep, FlakyTestInput> {
  readonly id = 'pl-flaky-tests';
  readonly namespace = 'pl' as const;
  readonly description =
    'Test steps in the configured test jobs that pass in some runs and fail in others across pipeline history.';

  detect(input: FlakyTestInput): DetectionReport<FlakyTestStep> {
    const minRuns = input.minRuns ?? DEFAULT_MIN_RUNS;
    const grouped = this.groupExecutions(this.collectExecutions(input));
    const matched: Array<DetectionMatch<FlakyTestStep>> = [];
    const unmatched: FlakyTestStep[] = [];

    for (const history of grouped.values()) {
      const step = this.summarize(history);

      if (step.runs < minRuns) {
        continue;
      }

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

  private collectExecutions(input: FlakyTestInput): TestExecutionResult[] {
    const executions: TestExecutionResult[] = [];

    for (const target of input.targets) {
      for (const run of input.runs) {
        if (run.path !== target.pipeline || !this.isWithinWindow(run, input)) {
          continue;
        }

        const job = (run.jobs ?? []).find((candidate) => candidate.name === target.job);

        if (!job) {
          continue;
        }

        for (const step of job.steps ?? []) {
          if (!step.name) {
            continue;
          }

          executions.push({
            workflowPath: run.path,
            jobName: job.name,
            stepName: step.name,
            conclusion: (step.conclusion || '').toLowerCase(),
            runId: run.id,
            runNumber: run.number,
            runAttempt: run.runAttempt ?? 1,
            completedAt: step.completedAt ?? run.completedAt,
          });
        }
      }
    }

    return executions;
  }

  private groupExecutions(executions: TestExecutionResult[]): Map<string, TestExecutionResult[]> {
    const grouped = new Map<string, TestExecutionResult[]>();

    for (const execution of executions) {
      const key = `${execution.workflowPath}::${execution.jobName}::${execution.stepName}`;
      const history = grouped.get(key) ?? [];
      history.push(execution);
      grouped.set(key, history);
    }

    return grouped;
  }

  private summarize(history: TestExecutionResult[]): FlakyTestStep {
    const first = history[0];
    const successes = history.filter((entry) => entry.conclusion === SUCCESS).length;
    const failures = history.filter((entry) => entry.conclusion === FAILURE).length;

    return {
      workflowPath: first.workflowPath,
      jobName: first.jobName,
      stepName: first.stepName,
      runs: history.length,
      successes,
      failures,
      flakeRate: history.length === 0 ? 0 : failures / history.length,
      outcomes: history.map((entry) => entry.conclusion),
      history: [...history].sort(
        (left, right) => left.runNumber - right.runNumber || left.runAttempt - right.runAttempt
      ),
    };
  }

  private buildEvidence(step: FlakyTestStep): DetectionMatch<FlakyTestStep>['evidence'] {
    return {
      description: `${step.jobName} / ${step.stepName} failed ${step.failures} of ${step.runs} runs`,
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

  private isWithinWindow(run: PipelineRun, input: FlakyTestInput): boolean {
    const timestamp = Date.parse(run.completedAt ?? run.createdAt);

    if (!Number.isFinite(timestamp)) {
      return true;
    }

    if (input.startDate) {
      const start = this.toBoundary(input.startDate, 'start');
      if (Number.isFinite(start) && timestamp < start) {
        return false;
      }
    }

    if (input.endDate) {
      const end = this.toBoundary(input.endDate, 'end');
      if (Number.isFinite(end) && timestamp > end) {
        return false;
      }
    }

    return true;
  }

  private toBoundary(value: string, boundary: 'start' | 'end'): number {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return Date.parse(boundary === 'end' ? `${value}T23:59:59.999Z` : `${value}T00:00:00.000Z`);
    }

    return Date.parse(value);
  }
}
