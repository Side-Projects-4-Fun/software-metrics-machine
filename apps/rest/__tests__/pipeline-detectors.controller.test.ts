import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  EnvironmentConfiguration,
  PipelinesDetectorService,
  type PipelineRun,
} from '@smmachine/core';
import { PipelineDetectorsController } from '../src/controllers/pipeline-detectors.controller';
import {
  PipelineJobBuilder,
  PipelineRunBuilder,
  PipelineStepBuilder,
} from '@smmachine/core/test/domain/domain-builders';

const WORKFLOW_PATH = '.github/workflows/ci.yml';

const successRun = new PipelineRunBuilder()
  .withId('run-1')
  .withNumber(1)
  .withName('CI')
  .withStatus('completed')
  .withConclusion('success')
  .withCreatedAt('2026-01-01T10:00:00.000Z')
  .withUpdatedAt('2026-01-01T10:00:00.000Z')
  .withCompletedAt('2026-01-01T10:00:00.000Z')
  .withStartedAt(undefined)
  .withRunAttempt(1)
  .withBranch('main')
  .withPath(WORKFLOW_PATH)
  .withJobs([
    new PipelineJobBuilder()
      .withRunId('run-1')
      .withId('job-run-1')
      .withName('test')
      .withStatus('completed')
      .withConclusion('success')
      .withStartedAt('2026-01-01T09:50:00.000Z')
      .withCompletedAt('2026-01-01T10:00:00.000Z')
      .withSteps([
        new PipelineStepBuilder()
          .withName('unit')
          .withConclusion('success')
          .withNumber(1)
          .withStartedAt('2026-01-01T09:50:00.000Z')
          .withCompletedAt('2026-01-01T10:00:00.000Z')
          .build(),
      ])
      .build(),
  ])
  .build();

const failureRun = new PipelineRunBuilder()
  .withId('run-2')
  .withNumber(2)
  .withName('CI')
  .withStatus('completed')
  .withConclusion('failure')
  .withCreatedAt('2026-02-01T10:00:00.000Z')
  .withUpdatedAt('2026-02-01T10:00:00.000Z')
  .withCompletedAt('2026-02-01T10:00:00.000Z')
  .withStartedAt(undefined)
  .withRunAttempt(1)
  .withBranch('main')
  .withPath(WORKFLOW_PATH)
  .withJobs([
    new PipelineJobBuilder()
      .withRunId('run-2')
      .withId('job-run-2')
      .withName('test')
      .withStatus('completed')
      .withConclusion('failure')
      .withStartedAt('2026-02-01T09:50:00.000Z')
      .withCompletedAt('2026-02-01T10:00:00.000Z')
      .withSteps([
        new PipelineStepBuilder()
          .withName('unit')
          .withConclusion('failure')
          .withNumber(1)
          .withStartedAt('2026-02-01T09:50:00.000Z')
          .withCompletedAt('2026-02-01T10:00:00.000Z')
          .build(),
      ])
      .build(),
  ])
  .build();

const thirdSuccessRun = new PipelineRunBuilder()
  .withId('run-3')
  .withNumber(3)
  .withName('CI')
  .withStatus('completed')
  .withConclusion('success')
  .withCreatedAt('2026-03-01T10:00:00.000Z')
  .withUpdatedAt('2026-03-01T10:00:00.000Z')
  .withCompletedAt('2026-03-01T10:00:00.000Z')
  .withStartedAt(undefined)
  .withRunAttempt(1)
  .withBranch('main')
  .withPath(WORKFLOW_PATH)
  .withJobs([
    new PipelineJobBuilder()
      .withRunId('run-3')
      .withId('job-run-3')
      .withName('test')
      .withStatus('completed')
      .withConclusion('success')
      .withStartedAt('2026-03-01T09:50:00.000Z')
      .withCompletedAt('2026-03-01T10:00:00.000Z')
      .withSteps([
        new PipelineStepBuilder()
          .withName('unit')
          .withConclusion('success')
          .withNumber(1)
          .withStartedAt('2026-03-01T09:50:00.000Z')
          .withCompletedAt('2026-03-01T10:00:00.000Z')
          .build(),
      ])
      .build(),
  ])
  .build();

describe('PipelineDetectorsController', () => {
  function createController(
    runs: PipelineRun[],
    testTargets: Array<{
      pipeline: string;
      job: string;
      kind?:
        | 'unit'
        | 'integration'
        | 'e2e'
        | 'acceptance'
        | 'functional'
        | 'component'
        | 'contract'
        | 'regression'
        | 'smoke'
        | 'performance'
        | 'accessibility';
    }> = [{ pipeline: WORKFLOW_PATH, job: 'test' }]
  ) {
    const pipelineRepository = {
      loadPipelines: vi.fn().mockResolvedValue(runs),
      loadPipelineJobs: vi.fn().mockResolvedValue([]),
    };
    const configuration = new EnvironmentConfiguration({
      testTargets,
    });
    const service = new PipelinesDetectorService(pipelineRepository, configuration);
    const controller = new PipelineDetectorsController(service);

    return { controller, pipelineRepository };
  }

  it('runs the flaky-tests detector by default', async () => {
    const { controller, pipelineRepository } = createController([successRun, failureRun]);

    const report = await controller.detect();

    expect(pipelineRepository.loadPipelines).toHaveBeenCalledWith({
      includeJobs: true,
      startDate: undefined,
      endDate: undefined,
      event: undefined,
    });
    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(100);
  });

  it('accepts the pl-flaky-tests alias', async () => {
    const { controller } = createController([successRun, failureRun]);

    const report = await controller.detect('pl-flaky-tests');

    expect(report.matchedCount).toBe(1);
  });

  it('rejects an unknown detector', async () => {
    const { controller } = createController([successRun, failureRun]);

    await expect(controller.detect('unknown')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forwards the min_runs override', async () => {
    const { controller } = createController([successRun, failureRun, thirdSuccessRun]);

    const report = await controller.detect('flaky-tests', undefined, undefined, '4');

    expect(report.total).toBe(0);
  });

  it('runs the test-failure-rate detector', async () => {
    const { controller } = createController([successRun, failureRun]);

    const report = await controller.detect('test-failure-rate');

    expect(report.detectorId).toBe('pl-test-failure-rate');
    expect(report.matchedCount).toBe(1);
    expect(report.summary).toMatchObject({ overallFailureRate: 0.5, totalFailures: 1 });
  });

  it('forwards the min_failure_rate override', async () => {
    const { controller } = createController([successRun, failureRun]);

    const report = await controller.detect(
      'test-failure-rate',
      undefined,
      undefined,
      undefined,
      '0.75'
    );

    expect(report.matchedCount).toBe(0);
  });

  it('runs the test-suite-duration detector', async () => {
    const { controller } = createController([successRun]);

    const report = await controller.detect('test-suite-duration');

    expect(report.detectorId).toBe('pl-test-suite-duration');
    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item).toMatchObject({
      jobName: 'test',
      averageMinutes: 10,
      medianMinutes: 10,
      latestMinutes: 10,
    });
  });

  it('forwards min_runs to the test-suite-duration detector', async () => {
    const { controller } = createController([successRun]);

    const report = await controller.detect('test-suite-duration', undefined, undefined, '2');

    expect(report.matchedCount).toBe(0);
  });

  it('runs the test-suite-continuity detector and forwards min_coverage', async () => {
    const { controller } = createController([successRun, failureRun]);

    const report = await controller.detect(
      'test-suite-continuity',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      '0.5'
    );

    expect(report).toMatchObject({
      detectorId: 'pl-test-suite-continuity',
      total: 1,
      matchedCount: 1,
      matchPercent: 100,
      summary: { minCoverage: 0.5, targetsWithoutRuns: 0 },
    });
  });

  it('marks continuity unmatched when the target job is absent from a matching run', async () => {
    const { controller } = createController([
      successRun,
      {
        ...failureRun,
        jobs: [],
      },
    ]);

    const report = await controller.detect('test-suite-continuity');

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.unmatched[0]).toMatchObject({
      runs: 2,
      runsWithJob: 1,
      runCoverage: 0.5,
      missingRuns: 1,
      isContinuous: false,
    });
  });

  it('runs the integration-test-executions detector for integration targets', async () => {
    const { controller } = createController(
      [successRun, failureRun],
      [{ pipeline: WORKFLOW_PATH, job: 'test', kind: 'integration' }]
    );

    const report = await controller.detect('integration-test-executions');

    expect(report).toMatchObject({
      detectorId: 'pl-integration-test-executions',
      total: 1,
      matchedCount: 1,
      matchPercent: 100,
      summary: {
        configuredIntegrationTargets: 1,
        targetsWithExecutions: 1,
        targetsWithoutExecutions: 0,
        totalExecutions: 2,
        totalRuns: 2,
      },
    });
  });

  it('ignores non-integration targets in the integration-test-executions detector', async () => {
    const { controller } = createController(
      [successRun, failureRun],
      [{ pipeline: WORKFLOW_PATH, job: 'test', kind: 'unit' }]
    );

    const report = await controller.detect('integration-test-executions');

    expect(report.total).toBe(0);
    expect(report.summary).toMatchObject({
      configuredIntegrationTargets: 0,
      totalExecutions: 0,
    });
  });

  it('forwards the date window to the pipeline repository', async () => {
    const { controller, pipelineRepository } = createController([successRun, failureRun]);

    const report = await controller.detect('flaky-tests', '2026-01-15');

    expect(pipelineRepository.loadPipelines).toHaveBeenCalledWith({
      includeJobs: true,
      startDate: '2026-01-15',
      endDate: undefined,
      event: undefined,
    });
    expect(report.total).toBe(0);
  });

  it('forwards the event filter to the pipeline repository', async () => {
    const pushRun = new PipelineRunBuilder()
      .withId('run-push')
      .withNumber(1)
      .withName('CI')
      .withStatus('completed')
      .withConclusion('success')
      .withCreatedAt('2026-01-01T10:00:00.000Z')
      .withUpdatedAt('2026-01-01T10:00:00.000Z')
      .withCompletedAt('2026-01-01T10:00:00.000Z')
      .withStartedAt(undefined)
      .withRunAttempt(1)
      .withBranch('main')
      .withEvent('push')
      .withPath(WORKFLOW_PATH)
      .withJobs([
        new PipelineJobBuilder()
          .withRunId('run-push')
          .withId('job-run-push')
          .withName('test')
          .withStatus('completed')
          .withConclusion('success')
          .withStartedAt('2026-01-01T09:50:00.000Z')
          .withCompletedAt('2026-01-01T10:00:00.000Z')
          .withSteps([
            new PipelineStepBuilder()
              .withName('unit')
              .withConclusion('success')
              .withNumber(1)
              .withStartedAt('2026-01-01T09:50:00.000Z')
              .withCompletedAt('2026-01-01T10:00:00.000Z')
              .build(),
          ])
          .build(),
      ])
      .build();
    const pullRequestRun = new PipelineRunBuilder()
      .withId('run-pr')
      .withNumber(2)
      .withName('CI')
      .withStatus('completed')
      .withConclusion('failure')
      .withCreatedAt('2026-02-01T10:00:00.000Z')
      .withUpdatedAt('2026-02-01T10:00:00.000Z')
      .withCompletedAt('2026-02-01T10:00:00.000Z')
      .withStartedAt(undefined)
      .withRunAttempt(1)
      .withBranch('main')
      .withEvent('pull_request')
      .withPath(WORKFLOW_PATH)
      .withJobs([
        new PipelineJobBuilder()
          .withRunId('run-pr')
          .withId('job-run-pr')
          .withName('test')
          .withStatus('completed')
          .withConclusion('failure')
          .withStartedAt('2026-02-01T09:50:00.000Z')
          .withCompletedAt('2026-02-01T10:00:00.000Z')
          .withSteps([
            new PipelineStepBuilder()
              .withName('unit')
              .withConclusion('failure')
              .withNumber(1)
              .withStartedAt('2026-02-01T09:50:00.000Z')
              .withCompletedAt('2026-02-01T10:00:00.000Z')
              .build(),
          ])
          .build(),
      ])
      .build();
    const { controller, pipelineRepository } = createController([pushRun, pullRequestRun]);

    await controller.detect(
      'flaky-tests',
      undefined,
      undefined,
      undefined,
      undefined,
      'pull_request'
    );

    expect(pipelineRepository.loadPipelines).toHaveBeenCalledWith({
      includeJobs: true,
      startDate: undefined,
      endDate: undefined,
      event: 'pull_request',
    });
  });
});
