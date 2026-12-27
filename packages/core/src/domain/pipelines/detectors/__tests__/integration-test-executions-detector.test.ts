import { describe, expect, it } from 'vitest';
import type { ConfigurableTestTarget } from '../../../../infrastructure/configuration';
import { IntegrationTestExecutionsDetector } from '../integration-test-executions-detector';
import { PipelineJobBuilder, PipelineRunBuilder } from '../../../../test/domain/domain-builders';

const PIPELINE = '.github/workflows/ci.yml';
const OTHER_PIPELINE = '.github/workflows/deploy.yml';

describe('IntegrationTestExecutionsDetector', () => {
  const detector = new IntegrationTestExecutionsDetector();

  it('counts matching job executions for integration targets only', () => {
    const targets: ConfigurableTestTarget[] = [
      { pipeline: PIPELINE, job: 'integration', kind: 'integration' },
      { pipeline: PIPELINE, job: 'unit', kind: 'unit' },
      { pipeline: PIPELINE, job: 'e2e', kind: 'e2e' },
      { pipeline: PIPELINE, job: 'untyped' },
    ];
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder().withId('job-1').withName('integration').build(),
        new PipelineJobBuilder().withId('job-2').withName('integration').build(),
        new PipelineJobBuilder().withId('job-3').withName('unit').build(),
        new PipelineJobBuilder().withId('job-4').withName('e2e').build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withId('job-5').withName('build').build()])
      .build();
    const otherWorkflowRun = new PipelineRunBuilder()
      .withId('run-3')
      .withPath(OTHER_PIPELINE)
      .withJobs([new PipelineJobBuilder().withId('job-6').withName('integration').build()])
      .build();

    const report = detector.detect({ targets, runs: [runOne, runTwo, otherWorkflowRun] });

    expect(report.detectorId).toBe('pl-integration-test-executions');
    expect(report.namespace).toBe('pl');
    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(0);
    expect(report.matchPercent).toBe(100);
    expect(report.matched[0].item).toEqual({
      workflowPath: PIPELINE,
      jobName: 'integration',
      kind: 'integration',
      runs: 2,
      executions: 2,
      hasExecutions: true,
    });
    expect(report.matched[0].evidence.description).toBe(
      'integration (integration) executed 2 time(s) across 2 matching runs'
    );
    expect(report.matched[0].evidence.details).toEqual({
      workflowPath: PIPELINE,
      jobName: 'integration',
      kind: 'integration',
      runs: 2,
      executions: 2,
    });
    expect(report.summary).toEqual({
      configuredIntegrationTargets: 1,
      targetsWithExecutions: 1,
      targetsWithoutExecutions: 0,
      totalExecutions: 2,
      totalRuns: 2,
    });
  });

  it('marks an integration target unmatched when the job does not execute', () => {
    const target: ConfigurableTestTarget = {
      pipeline: PIPELINE,
      job: 'integration',
      kind: 'integration',
    };
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('build').build()])
      .build();

    const report = detector.detect({ targets: [target], runs: [run] });

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
    expect(report.unmatched[0]).toEqual({
      workflowPath: PIPELINE,
      jobName: 'integration',
      kind: 'integration',
      runs: 1,
      executions: 0,
      hasExecutions: false,
    });
    expect(report.summary).toEqual({
      configuredIntegrationTargets: 1,
      targetsWithExecutions: 0,
      targetsWithoutExecutions: 1,
      totalExecutions: 0,
      totalRuns: 1,
    });
  });

  it('marks an integration target unmatched when there are no matching runs', () => {
    const target: ConfigurableTestTarget = {
      pipeline: PIPELINE,
      job: 'integration',
      kind: 'integration',
    };
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(OTHER_PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('integration').build()])
      .build();

    const report = detector.detect({ targets: [target], runs: [run] });

    expect(report.matchedCount).toBe(0);
    expect(report.unmatched[0]).toEqual({
      workflowPath: PIPELINE,
      jobName: 'integration',
      kind: 'integration',
      runs: 0,
      executions: 0,
      hasExecutions: false,
    });
    expect(report.summary).toMatchObject({
      configuredIntegrationTargets: 1,
      targetsWithExecutions: 0,
      targetsWithoutExecutions: 1,
      totalExecutions: 0,
      totalRuns: 0,
    });
  });

  it('aggregates multiple integration targets and de-duplicates matching runs', () => {
    const targets: ConfigurableTestTarget[] = [
      { pipeline: PIPELINE, job: 'integration-api', kind: 'integration' },
      { pipeline: PIPELINE, job: 'integration-ui', kind: 'integration' },
    ];
    const runOne = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder().withId('job-1').withName('integration-api').build(),
        new PipelineJobBuilder().withId('job-2').withName('integration-ui').build(),
      ])
      .build();
    const runTwo = new PipelineRunBuilder()
      .withId('run-2')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withId('job-3').withName('integration-api').build()])
      .build();

    const report = detector.detect({ targets, runs: [runOne, runTwo] });

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(2);
    expect(report.matchPercent).toBe(100);
    expect(report.matched[0].item).toMatchObject({
      jobName: 'integration-api',
      runs: 2,
      executions: 2,
      hasExecutions: true,
    });
    expect(report.matched[1].item).toMatchObject({
      jobName: 'integration-ui',
      runs: 2,
      executions: 1,
      hasExecutions: true,
    });
    expect(report.summary).toEqual({
      configuredIntegrationTargets: 2,
      targetsWithExecutions: 2,
      targetsWithoutExecutions: 0,
      totalExecutions: 3,
      totalRuns: 2,
    });
  });

  it('returns an empty report when no integration targets are configured', () => {
    const target: ConfigurableTestTarget = { pipeline: PIPELINE, job: 'unit', kind: 'unit' };
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('unit').build()])
      .build();

    const report = detector.detect({ targets: [target], runs: [run] });

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toEqual({
      configuredIntegrationTargets: 0,
      targetsWithExecutions: 0,
      targetsWithoutExecutions: 0,
      totalExecutions: 0,
      totalRuns: 0,
    });
  });
});
