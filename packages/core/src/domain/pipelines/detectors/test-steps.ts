import type { TestTargetKind } from '../../../infrastructure/configuration';
import type { PipelineRun } from '../pipeline-types';

export interface TestTarget {
  pipeline: string;
  job: string;
  kind?: TestTargetKind;
}

export interface TestExecutionResult {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  stepName: string;
  conclusion: string;
  runId: string;
  runNumber: number;
  runAttempt: number;
  commit?: string;
  completedAt?: string;
}

export interface TestStepStats {
  workflowPath: string;
  jobName: string;
  kind?: TestTargetKind;
  stepName: string;
  runs: number;
  successes: number;
  failures: number;
  outcomes: string[];
  history: TestExecutionResult[];
}

export interface TestStepsInput {
  targets: TestTarget[];
  runs: PipelineRun[];
  minRuns?: number;
  startDate?: string;
  endDate?: string;
}

export const DEFAULT_TEST_STEP_MIN_RUNS = 2;

export function computeFailureRate(failures: number, runs: number): number {
  return runs === 0 ? 0 : failures / runs;
}

export function formatTargetLabel(kind: TestTargetKind | undefined, jobName: string): string {
  return kind ? `${kind} (${jobName})` : jobName;
}

export function describeStepFailure(
  jobName: string,
  stepName: string,
  failures: number,
  runs: number,
  kind?: TestTargetKind
): string {
  return `${formatTargetLabel(kind, jobName)} / ${stepName} failed ${failures} of ${runs} runs`;
}

const SUCCESS = 'success';
const FAILURE = 'failure';

function toBoundary(value: string, boundary: 'start' | 'end'): number {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return Date.parse(boundary === 'end' ? `${value}T23:59:59.999Z` : `${value}T00:00:00.000Z`);
  }

  return Date.parse(value);
}

function isWithinWindow(run: PipelineRun, input: TestStepsInput): boolean {
  const timestamp = Date.parse(run.completedAt ?? run.createdAt);

  if (!Number.isFinite(timestamp)) {
    return true;
  }

  if (input.startDate) {
    const start = toBoundary(input.startDate, 'start');
    if (Number.isFinite(start) && timestamp < start) {
      return false;
    }
  }

  if (input.endDate) {
    const end = toBoundary(input.endDate, 'end');
    if (Number.isFinite(end) && timestamp > end) {
      return false;
    }
  }

  return true;
}

export interface TargetRun {
  target: TestTarget;
  run: PipelineRun;
}

export function collectTargetRuns(input: TestStepsInput): TargetRun[] {
  const targetRuns: TargetRun[] = [];

  for (const target of input.targets) {
    for (const run of input.runs) {
      if (run.path !== target.pipeline || !isWithinWindow(run, input)) {
        continue;
      }

      targetRuns.push({ target, run });
    }
  }

  return targetRuns;
}

function collectExecutions(input: TestStepsInput): TestExecutionResult[] {
  const executions: TestExecutionResult[] = [];

  for (const { target, run } of collectTargetRuns(input)) {
    const jobs = (run.jobs ?? []).filter((candidate) => candidate.name === target.job);

    for (const job of jobs) {
      for (const step of job.steps ?? []) {
        if (!step.name) {
          continue;
        }

        executions.push({
          workflowPath: run.path,
          jobName: job.name,
          kind: target.kind,
          stepName: step.name,
          conclusion: (step.conclusion || '').toLowerCase(),
          runId: run.id,
          runNumber: run.number,
          runAttempt: job.runAttempt ?? run.runAttempt ?? 1,
          commit: run.commit,
          completedAt: step.completedAt ?? run.completedAt,
        });
      }
    }
  }

  return executions;
}

function groupExecutions(executions: TestExecutionResult[]): Map<string, TestExecutionResult[]> {
  const grouped = new Map<string, TestExecutionResult[]>();

  for (const execution of executions) {
    const key = `${execution.workflowPath}::${execution.jobName}::${execution.stepName}::${execution.kind ?? ''}`;
    const history = grouped.get(key) ?? [];
    history.push(execution);
    grouped.set(key, history);
  }

  return grouped;
}

function summarize(history: TestExecutionResult[]): TestStepStats {
  const first = history[0];
  const successes = history.filter((entry) => entry.conclusion === SUCCESS).length;
  const failures = history.filter((entry) => entry.conclusion === FAILURE).length;

  return {
    workflowPath: first.workflowPath,
    jobName: first.jobName,
    kind: first.kind,
    stepName: first.stepName,
    runs: history.length,
    successes,
    failures,
    outcomes: history.map((entry) => entry.conclusion),
    history: [...history].sort(
      (left, right) => left.runNumber - right.runNumber || left.runAttempt - right.runAttempt
    ),
  };
}

export function collectTestStepStats(input: TestStepsInput): TestStepStats[] {
  return Array.from(groupExecutions(collectExecutions(input)).values()).map((history) =>
    summarize(history)
  );
}
