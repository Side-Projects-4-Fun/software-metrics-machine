import {
  buildDetectionReport,
  type Detector,
  type DetectionMatch,
  type DetectionReport,
} from '../../../detectors';
import type { TestTargetKind } from '../../../infrastructure/configuration';
import type { PipelineRun } from '../pipeline-types';
import {
  collectTargetRuns,
  formatTargetLabel,
  type TargetRun,
  type TestStepsInput,
  type TestTarget,
} from './test-steps';

export type TestSuiteDurationInput = TestStepsInput;

export interface TestSuiteDuration {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  runs: number;
  totalMinutes: number;
  averageMinutes: number;
  medianMinutes: number;
  minMinutes: number;
  maxMinutes: number;
  latestMinutes: number;
  latestCompletedAt?: string;
}

interface SuiteExecution {
  durationMinutes: number;
  runNumber: number;
  runAttempt: number;
  completedAt?: string;
}

const DEFAULT_SUITE_MIN_RUNS = 1;

export class TestSuiteDurationDetector implements Detector<
  TestSuiteDuration,
  TestSuiteDurationInput
> {
  readonly id = 'pl-test-suite-duration';
  readonly namespace = 'pl' as const;
  readonly description =
    'Execution time of the configured test suite jobs, measured from job start to job completion.';

  detect(input: TestSuiteDurationInput): DetectionReport<TestSuiteDuration> {
    const minRuns = input.minRuns ?? DEFAULT_SUITE_MIN_RUNS;
    const targetRuns = collectTargetRuns(input);
    const suites = input.targets.map((target) => this.summarize(target, targetRuns));
    const measured = suites.filter((suite) => suite.runs >= minRuns);
    const missing = suites.filter((suite) => suite.runs < minRuns);

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: suites.length,
      matched: measured.map((item) => ({ item, evidence: this.buildEvidence(item) })),
      unmatched: missing,
      summary: {
        measuredSuites: measured.length,
        missingSuites: missing.length,
        totalSuites: suites.length,
        totalRuns: suites.reduce((sum, suite) => sum + suite.runs, 0),
      },
    });
  }

  private summarize(target: TestTarget, targetRuns: TargetRun[]): TestSuiteDuration {
    const executions = this.collectExecutions(target, targetRuns);

    if (executions.length === 0) {
      return {
        workflowPath: target.pipeline,
        jobName: target.job,
        kind: target.kind,
        runs: 0,
        totalMinutes: 0,
        averageMinutes: 0,
        medianMinutes: 0,
        minMinutes: 0,
        maxMinutes: 0,
        latestMinutes: 0,
      };
    }

    const durations = executions
      .map((execution) => execution.durationMinutes)
      .sort((left, right) => left - right);
    const totalMinutes = durations.reduce((sum, value) => sum + value, 0);
    const latest = [...executions].sort(
      (left, right) => left.runNumber - right.runNumber || left.runAttempt - right.runAttempt
    )[executions.length - 1];

    return {
      workflowPath: target.pipeline,
      jobName: target.job,
      kind: target.kind,
      runs: durations.length,
      totalMinutes,
      averageMinutes: totalMinutes / durations.length,
      medianMinutes: this.median(durations),
      minMinutes: durations[0],
      maxMinutes: durations[durations.length - 1],
      latestMinutes: latest.durationMinutes,
      latestCompletedAt: latest.completedAt,
    };
  }

  private collectExecutions(target: TestTarget, targetRuns: TargetRun[]): SuiteExecution[] {
    const executions: SuiteExecution[] = [];

    for (const { target: candidate, run } of targetRuns) {
      if (
        candidate.pipeline !== target.pipeline ||
        candidate.job !== target.job ||
        candidate.kind !== target.kind
      ) {
        continue;
      }

      const timing = this.jobTiming(run, target.job);

      if (!timing) {
        continue;
      }

      executions.push({
        durationMinutes: timing.durationMinutes,
        runNumber: run.number,
        runAttempt: run.runAttempt ?? 1,
        completedAt: timing.completedAt ?? run.completedAt,
      });
    }

    return executions;
  }

  private jobTiming(
    run: PipelineRun,
    jobName: string
  ): { durationMinutes: number; completedAt?: string } | null {
    const job = (run.jobs ?? []).find((candidate) => candidate.name === jobName);

    if (!job?.startedAt || !job.completedAt) {
      return null;
    }

    const start = Date.parse(job.startedAt);
    const end = Date.parse(job.completedAt);

    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
      return null;
    }

    return {
      durationMinutes: (end - start) / 60000,
      completedAt: job.completedAt,
    };
  }

  private median(sorted: number[]): number {
    const middle = Math.floor(sorted.length / 2);

    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  }

  private buildEvidence(suite: TestSuiteDuration): DetectionMatch<TestSuiteDuration>['evidence'] {
    return {
      description: `${formatTargetLabel(suite.kind, suite.jobName)} averaged ${suite.averageMinutes.toFixed(2)} minutes across ${suite.runs} runs`,
      details: {
        averageMinutes: suite.averageMinutes,
        medianMinutes: suite.medianMinutes,
        minMinutes: suite.minMinutes,
        maxMinutes: suite.maxMinutes,
        latestMinutes: suite.latestMinutes,
        runs: suite.runs,
        latestCompletedAt: suite.latestCompletedAt,
      },
    };
  }
}
