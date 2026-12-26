import {
  buildDetectionReport,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
} from '../../../detectors';
import {
  collectTargetRuns,
  formatTargetLabel,
  type TargetRun,
  type TestStepsInput,
  type TestTarget,
} from './test-steps';

export interface IntegrationTestExecutionsTarget {
  workflowPath: string;
  jobName: string;
  kind: 'integration';
  runs: number;
  executions: number;
  hasExecutions: boolean;
}

export type IntegrationTestExecutionsInput = TestStepsInput;

export interface IntegrationTestExecutionsSummary {
  configuredIntegrationTargets: number;
  targetsWithExecutions: number;
  targetsWithoutExecutions: number;
  totalExecutions: number;
  totalRuns: number;
}

function isIntegrationTarget(target: TestTarget): target is TestTarget & { kind: 'integration' } {
  return target.kind === 'integration';
}

export class IntegrationTestExecutionsDetector implements Detector<
  IntegrationTestExecutionsTarget,
  IntegrationTestExecutionsInput
> {
  readonly id = 'pl-integration-test-executions';
  readonly namespace = 'pl' as const;
  readonly description =
    'Execution counts of dedicated integration test jobs in configured pipeline runs.';

  detect(input: IntegrationTestExecutionsInput): DetectionReport<IntegrationTestExecutionsTarget> {
    const integrationTargets = input.targets.filter(isIntegrationTarget);
    const targetRuns = collectTargetRuns({ ...input, targets: integrationTargets });
    const items = integrationTargets.map((target) => this.toTarget(target, targetRuns));
    const matched = items
      .filter((item) => item.hasExecutions)
      .map((item) => ({ item, evidence: this.buildEvidence(item) }));
    const unmatched = items.filter((item) => !item.hasExecutions);
    const workflowRuns = new Set(
      targetRuns.map(({ run }) => `${run.path}::${run.id}::${run.runAttempt}`)
    );

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: items.length,
      matched,
      unmatched,
      summary: {
        configuredIntegrationTargets: items.length,
        targetsWithExecutions: matched.length,
        targetsWithoutExecutions: unmatched.length,
        totalExecutions: items.reduce((sum, item) => sum + item.executions, 0),
        totalRuns: workflowRuns.size,
      },
    });
  }

  private toTarget(
    target: TestTarget & { kind: 'integration' },
    targetRuns: TargetRun[]
  ): IntegrationTestExecutionsTarget {
    const matchingRuns = targetRuns.filter((entry) => entry.target === target);
    const executions = matchingRuns.reduce(
      (sum, { run }) => sum + (run.jobs ?? []).filter((job) => job.name === target.job).length,
      0
    );

    return {
      workflowPath: target.pipeline,
      jobName: target.job,
      kind: 'integration',
      runs: matchingRuns.length,
      executions,
      hasExecutions: executions > 0,
    };
  }

  private buildEvidence(
    item: IntegrationTestExecutionsTarget
  ): DetectionMatch<IntegrationTestExecutionsTarget>['evidence'] {
    return {
      description: `${formatTargetLabel(item.kind, item.jobName)} executed ${item.executions} time(s) across ${item.runs} matching runs`,
      details: {
        workflowPath: item.workflowPath,
        jobName: item.jobName,
        kind: item.kind,
        runs: item.runs,
        executions: item.executions,
      },
    };
  }
}
