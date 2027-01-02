import { describe, expect, it } from 'vitest';
import { DefaultPipelinesService } from '..';
import { TimeZoneProvider } from '../../../infrastructure';
import { PipelineJobBuilder, PipelineRunBuilder } from '../../../test/domain/domain-builders';
import { PipelineDeploymentRunBuilder } from '../../../test/domain/evaluation-builders';
import { TestConfigurationBuilder } from '../../../test/domain/configuration-builder';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';
import { PipelinesRepositoryBuilder } from '../../../test/repositories/repository-builders';

const logger = new MockLoggerBuilder().build();

describe('PipelinesService behavior', () => {
  it('calculates exact run totals and success rate from repository data', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        new PipelineRunBuilder()
          .withId('success-run')
          .withNumber(1)
          .withConclusion('success')
          .withCreatedAt('2025-01-01T10:00:00Z')
          .withCompletedAt('2025-01-01T10:15:00Z')
          .withBranch('main')
          .build(),
        new PipelineRunBuilder()
          .withId('failure-run')
          .withNumber(2)
          .withConclusion('failure')
          .withCreatedAt('2025-01-02T10:00:00Z')
          .withCompletedAt('2025-01-02T10:20:00Z')
          .withBranch('develop')
          .build(),
      ])
      .build();
    const service = new DefaultPipelinesService(
      repository,
      undefined,
      logger,
      new TimeZoneProvider('UTC')
    );

    const metrics = await service.getMetrics();

    expect(metrics.totalRuns).toBe(2);
    expect(metrics.successfulRuns).toBe(1);
    expect(metrics.failedRuns).toBe(1);
    expect(metrics.successRate).toBe(50);
    expect(metrics.value).toBe(0);
  });

  it('filters repository runs by target branch before calculating metrics', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        new PipelineRunBuilder()
          .withId('main-run')
          .withConclusion('success')
          .withBranch('main')
          .build(),
        new PipelineRunBuilder()
          .withId('develop-run')
          .withConclusion('failure')
          .withBranch('develop')
          .build(),
      ])
      .build();
    const service = new DefaultPipelinesService(
      repository,
      undefined,
      logger,
      new TimeZoneProvider('UTC')
    );

    const metrics = await service.getMetrics({ targetBranch: 'main' });

    expect(metrics.totalRuns).toBe(1);
    expect(metrics.successfulRuns).toBe(1);
    expect(metrics.failedRuns).toBe(0);
    expect(metrics.successRate).toBe(100);
  });

  it('fills daily deployment gaps for configured deployment targets', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        new PipelineDeploymentRunBuilder()
          .withDeployment({
            id: 'deploy-1',
            number: 1,
            name: 'Build',
            createdAt: '2025-01-01T08:00:00Z',
            updatedAt: '2025-01-01T08:00:00Z',
            path: '.github/workflows/release.yml',
            jobId: 'job-1',
            jobName: 'deploy-production',
            jobStartedAt: '2025-01-01T08:00:00Z',
            jobCompletedAt: '2025-01-01T08:00:00Z',
          })
          .build(),
        new PipelineDeploymentRunBuilder()
          .withDeployment({
            id: 'deploy-3',
            number: 2,
            name: 'Build',
            createdAt: '2025-01-03T08:00:00Z',
            updatedAt: '2025-01-03T08:00:00Z',
            path: '.github/workflows/release.yml',
            jobId: 'job-3',
            jobName: 'deploy-production',
            jobStartedAt: '2025-01-03T08:00:00Z',
            jobCompletedAt: '2025-01-03T08:00:00Z',
          })
          .build(),
      ])
      .build();
    const service = new DefaultPipelinesService(
      repository,
      new TestConfigurationBuilder()
        .withDeploymentFrequencyTargets([
          { pipeline: '.github/workflows/release.yml', job: 'deploy-production' },
        ])
        .build(),
      logger,
      new TimeZoneProvider('UTC')
    );

    const frequency = await service.getDeploymentFrequency('day');

    expect(frequency).toEqual([
      { period: '2025-01-01', count: 1 },
      { period: '2025-01-02', count: 0 },
      { period: '2025-01-03', count: 1 },
    ]);
  });

  it('aggregates deployment frequency by week using the timezone provider keys', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        new PipelineDeploymentRunBuilder()
          .withDeployment({
            id: 'deploy-1',
            number: 1,
            name: 'Build',
            createdAt: '2025-01-01T08:00:00Z',
            updatedAt: '2025-01-01T08:00:00Z',
            path: '.github/workflows/release.yml',
            jobId: 'job-1',
            jobName: 'deploy-production',
            jobStartedAt: '2025-01-01T08:00:00Z',
            jobCompletedAt: '2025-01-01T08:00:00Z',
          })
          .build(),
        new PipelineDeploymentRunBuilder()
          .withDeployment({
            id: 'deploy-3',
            number: 2,
            name: 'Build',
            createdAt: '2025-01-03T08:00:00Z',
            updatedAt: '2025-01-03T08:00:00Z',
            path: '.github/workflows/release.yml',
            jobId: 'job-3',
            jobName: 'deploy-production',
            jobStartedAt: '2025-01-03T08:00:00Z',
            jobCompletedAt: '2025-01-03T08:00:00Z',
          })
          .build(),
      ])
      .build();
    const service = new DefaultPipelinesService(
      repository,
      new TestConfigurationBuilder()
        .withDeploymentFrequencyTargets([
          { pipeline: '.github/workflows/release.yml', job: 'deploy-production' },
        ])
        .build(),
      logger,
      new TimeZoneProvider('UTC')
    );

    const frequency = await service.getDeploymentFrequency('week');

    // 2025-01-01 (Wed) and 2025-01-03 (Fri) both fall in ISO week 2025-W01,
    // which is the week containing January 4th.
    expect(frequency).toEqual([{ period: '2025-W01', count: 2 }]);
  });

  it('aggregates deployment frequency by month', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        new PipelineDeploymentRunBuilder()
          .withDeployment({
            id: 'deploy-1',
            number: 1,
            name: 'Build',
            createdAt: '2025-01-01T08:00:00Z',
            updatedAt: '2025-01-01T08:00:00Z',
            path: '.github/workflows/release.yml',
            jobId: 'job-1',
            jobName: 'deploy-production',
            jobStartedAt: '2025-01-01T08:00:00Z',
            jobCompletedAt: '2025-01-01T08:00:00Z',
          })
          .build(),
        new PipelineDeploymentRunBuilder()
          .withDeployment({
            id: 'deploy-3',
            number: 2,
            name: 'Build',
            createdAt: '2025-01-03T08:00:00Z',
            updatedAt: '2025-01-03T08:00:00Z',
            path: '.github/workflows/release.yml',
            jobId: 'job-3',
            jobName: 'deploy-production',
            jobStartedAt: '2025-01-03T08:00:00Z',
            jobCompletedAt: '2025-01-03T08:00:00Z',
          })
          .build(),
      ])
      .build();
    const service = new DefaultPipelinesService(
      repository,
      new TestConfigurationBuilder()
        .withDeploymentFrequencyTargets([
          { pipeline: '.github/workflows/release.yml', job: 'deploy-production' },
        ])
        .build(),
      logger,
      new TimeZoneProvider('UTC')
    );

    const frequency = await service.getDeploymentFrequency('month');

    expect(frequency).toEqual([{ period: '2025-01', count: 2 }]);
  });

  it('collapses parallel matrix job legs onto a single job in metrics and duration', async () => {
    // Matrix legs run in parallel and share the same wall-clock duration, so they
    // must be reported as a single logical job (e.g. `test`) instead of three
    // fragmented entries `test (1)`, `test (2)`, `test (3)`.
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        new PipelineRunBuilder()
          .withId('run-1')
          .withPath('.github/workflows/ci.yml')
          .withCreatedAt('2025-01-01T10:00:00Z')
          .withJobs([
            new PipelineJobBuilder()
              .withName('test (1)')
              .withConclusion('success')
              .withStartedAt('2025-01-01T10:00:00Z')
              .withCompletedAt('2025-01-01T10:05:00Z')
              .build(),
            new PipelineJobBuilder()
              .withName('test (2)')
              .withConclusion('success')
              .withStartedAt('2025-01-01T10:00:00Z')
              .withCompletedAt('2025-01-01T10:05:00Z')
              .build(),
            new PipelineJobBuilder()
              .withName('test (3)')
              .withConclusion('failure')
              .withStartedAt('2025-01-01T10:00:00Z')
              .withCompletedAt('2025-01-01T10:05:00Z')
              .build(),
          ])
          .build(),
      ])
      .build();
    const service = new DefaultPipelinesService(
      repository,
      undefined,
      logger,
      new TimeZoneProvider('UTC')
    );

    const jobMetrics = await service.getJobMetrics();

    expect(jobMetrics).toHaveLength(1);
    expect(jobMetrics[0]).toEqual(
      expect.objectContaining({
        jobName: 'test',
        workflowName: '.github/workflows/ci.yml',
        totalRuns: 3,
        successCount: 2,
        failureCount: 1,
        successRate: 66.67,
        // Parallel legs all took 5 minutes; the average is 5, not 15.
        value: 5,
      })
    );
  });

  it('calculates exact job metrics for workflow jobs', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        new PipelineRunBuilder()
          .withId('success-run')
          .withPath('.github/workflows/ci.yml')
          .withJobs([
            new PipelineJobBuilder()
              .withName('test')
              .withConclusion('success')
              .withStartedAt('2025-01-01T10:00:00Z')
              .withCompletedAt('2025-01-01T10:05:00Z')
              .build(),
          ])
          .build(),
        new PipelineRunBuilder()
          .withId('failure-run')
          .withPath('.github/workflows/ci.yml')
          .withJobs([
            new PipelineJobBuilder()
              .withName('test')
              .withConclusion('failure')
              .withStartedAt('2025-01-02T10:00:00Z')
              .withCompletedAt('2025-01-02T10:10:00Z')
              .build(),
          ])
          .build(),
      ])
      .build();
    const service = new DefaultPipelinesService(
      repository,
      undefined,
      logger,
      new TimeZoneProvider('UTC')
    );

    const jobMetrics = await service.getJobMetrics();

    expect(jobMetrics).toEqual([
      expect.objectContaining({
        jobName: 'test',
        workflowName: '.github/workflows/ci.yml',
        totalRuns: 2,
        successCount: 1,
        failureCount: 1,
        successRate: 50,
        failureRate: 50,
        value: 7.5,
      }),
    ]);
  });
});
