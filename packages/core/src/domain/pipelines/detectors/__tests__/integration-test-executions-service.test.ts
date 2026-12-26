import { describe, expect, it } from 'vitest';
import { EnvironmentConfiguration } from '../../../../infrastructure/configuration';
import { PipelineJobBuilder, PipelineRunBuilder } from '../../../../test/domain/domain-builders';
import { PipelinesRepositoryBuilder } from '../../../../test/repositories/repository-builders';
import { PipelinesDetectorService } from '../pipelines-detector-service';

const PIPELINE = '.github/workflows/ci.yml';

describe('PipelinesDetectorService integration test executions detection', () => {
  it('reports only integration targets and counts matching job executions', async () => {
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([
        new PipelineJobBuilder().withId('job-1').withName('integration').build(),
        new PipelineJobBuilder().withId('job-2').withName('unit').build(),
      ])
      .build();
    const repository = new PipelinesRepositoryBuilder().withPipelineRuns([run]).build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({
        testTargets: [
          { pipeline: PIPELINE, job: 'integration', kind: 'integration' },
          { pipeline: PIPELINE, job: 'unit', kind: 'unit' },
        ],
      })
    );

    const report = await service.detectIntegrationTestExecutions();

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item).toMatchObject({
      workflowPath: PIPELINE,
      jobName: 'integration',
      kind: 'integration',
      runs: 1,
      executions: 1,
      hasExecutions: true,
    });
    expect(report.summary).toEqual({
      configuredIntegrationTargets: 1,
      targetsWithExecutions: 1,
      targetsWithoutExecutions: 0,
      totalExecutions: 1,
      totalRuns: 1,
    });
  });

  it('filters runs by event before counting integration executions', async () => {
    const pushRun = new PipelineRunBuilder()
      .withId('run-push')
      .withPath(PIPELINE)
      .withEvent('push')
      .withJobs([new PipelineJobBuilder().withName('integration').build()])
      .build();
    const pullRequestRun = new PipelineRunBuilder()
      .withId('run-pr')
      .withPath(PIPELINE)
      .withEvent('pull_request')
      .withJobs([new PipelineJobBuilder().withName('integration').build()])
      .build();
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([pushRun, pullRequestRun])
      .build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({
        testTargets: [{ pipeline: PIPELINE, job: 'integration', kind: 'integration' }],
      })
    );

    const report = await service.detectIntegrationTestExecutions({ event: 'push' });

    expect(report.matched[0].item).toMatchObject({
      runs: 1,
      executions: 1,
      hasExecutions: true,
    });
    expect(report.summary).toMatchObject({
      totalExecutions: 1,
      totalRuns: 1,
    });
  });

  it('returns an empty report when no integration targets are configured', async () => {
    const run = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('unit').build()])
      .build();
    const repository = new PipelinesRepositoryBuilder().withPipelineRuns([run]).build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({
        testTargets: [{ pipeline: PIPELINE, job: 'unit', kind: 'unit' }],
      })
    );

    const report = await service.detectIntegrationTestExecutions();

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      configuredIntegrationTargets: 0,
      totalExecutions: 0,
      totalRuns: 0,
    });
  });
});
