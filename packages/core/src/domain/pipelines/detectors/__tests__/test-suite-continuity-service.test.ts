import { describe, expect, it } from 'vitest';
import {
  EnvironmentConfiguration,
  type ConfigurableTestTarget,
} from '../../../../infrastructure/configuration';
import { PipelineJobBuilder, PipelineRunBuilder } from '../../../../test/domain/domain-builders';
import { PipelinesRepositoryBuilder } from '../../../../test/repositories/repository-builders';
import { PipelinesDetectorService } from '../pipelines-detector-service';

const PIPELINE = '.github/workflows/ci.yml';
const TARGET: ConfigurableTestTarget = { pipeline: PIPELINE, job: 'test', kind: 'unit' };

describe('PipelinesDetectorService continuity detection', () => {
  it('detects continuity over cached runs and forwards the minimum coverage', async () => {
    const runWithJob = new PipelineRunBuilder()
      .withId('run-1')
      .withPath(PIPELINE)
      .withJobs([new PipelineJobBuilder().withName('test').build()])
      .build();
    const runWithoutJob = new PipelineRunBuilder()
      .withId('run-2')
      .withPath(PIPELINE)
      .withJobs([])
      .build();
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([runWithJob, runWithoutJob])
      .build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({ testTargets: [TARGET] })
    );

    const defaultReport = await service.detectTestSuiteContinuity();
    const relaxedReport = await service.detectTestSuiteContinuity({ minCoverage: 0.5 });

    expect(defaultReport.total).toBe(1);
    expect(defaultReport.matchedCount).toBe(0);
    expect(defaultReport.unmatchedCount).toBe(1);
    expect(relaxedReport.matchedCount).toBe(1);
    expect(relaxedReport.matched[0].item).toMatchObject({
      workflowPath: PIPELINE,
      jobName: 'test',
      kind: 'unit',
      runs: 2,
      runsWithJob: 1,
      runCoverage: 0.5,
      missingRuns: 1,
      isContinuous: true,
    });
    expect(relaxedReport.summary).toMatchObject({ minCoverage: 0.5 });
  });

  it('filters runs by event before evaluating continuity', async () => {
    const pushRun = new PipelineRunBuilder()
      .withId('run-push')
      .withPath(PIPELINE)
      .withEvent('push')
      .withJobs([new PipelineJobBuilder().withName('test').build()])
      .build();
    const pullRequestRun = new PipelineRunBuilder()
      .withId('run-pr')
      .withPath(PIPELINE)
      .withEvent('pull_request')
      .withJobs([])
      .build();
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([pushRun, pullRequestRun])
      .build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({ testTargets: [TARGET] })
    );

    const report = await service.detectTestSuiteContinuity({ event: 'push' });

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item).toMatchObject({
      runs: 1,
      runsWithJob: 1,
      isContinuous: true,
    });
  });
});
