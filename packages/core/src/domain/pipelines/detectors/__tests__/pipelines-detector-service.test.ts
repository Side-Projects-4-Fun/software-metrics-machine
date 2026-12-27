import { describe, expect, it } from 'vitest';
import {
  EnvironmentConfiguration,
  type ConfigurableTestTarget,
} from '../../../../infrastructure/configuration';
import {
  PipelineJobBuilder,
  PipelineRunBuilder,
  PipelineStepBuilder,
} from '../../../../test/domain/domain-builders';
import { PipelinesRepositoryBuilder } from '../../../../test/repositories/repository-builders';
import { PipelinesDetectorService } from '../pipelines-detector-service';

const PIPELINE = '.github/workflows/ci.yml';
const TARGET: ConfigurableTestTarget = { pipeline: PIPELINE, job: 'test', kind: 'unit' };

describe('PipelinesDetectorService event filter', () => {
  it('assesses runs from every event when no event filter is provided', async () => {
    const pushRun = new PipelineRunBuilder()
      .withId('run-push')
      .withPath(PIPELINE)
      .withEvent('push')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const pullRequestRun = new PipelineRunBuilder()
      .withId('run-pr')
      .withPath(PIPELINE)
      .withEvent('pull_request')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const scheduleRun = new PipelineRunBuilder()
      .withId('run-schedule')
      .withPath(PIPELINE)
      .withEvent('schedule')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([pushRun, pullRequestRun, scheduleRun])
      .build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({ testTargets: [TARGET] })
    );

    const report = await service.detectTestSuiteDuration();

    expect(report.matched).toHaveLength(1);
    expect(report.matched[0].item).toMatchObject({ jobName: TARGET.job, kind: 'unit', runs: 3 });
  });

  it('filters the run history to a single event', async () => {
    const pushRun = new PipelineRunBuilder()
      .withId('run-push')
      .withPath(PIPELINE)
      .withEvent('push')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const pullRequestRun = new PipelineRunBuilder()
      .withId('run-pr')
      .withPath(PIPELINE)
      .withEvent('pull_request')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([pushRun, pullRequestRun])
      .build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({ testTargets: [TARGET] })
    );

    const report = await service.detectTestSuiteDuration({ event: 'pull_request' });

    expect(report.matched).toHaveLength(1);
    expect(report.matched[0].item).toMatchObject({ jobName: TARGET.job, runs: 1 });
  });

  it('accepts comma-separated event values', async () => {
    const pushRun = new PipelineRunBuilder()
      .withId('run-push')
      .withPath(PIPELINE)
      .withEvent('push')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const pullRequestRun = new PipelineRunBuilder()
      .withId('run-pr')
      .withPath(PIPELINE)
      .withEvent('pull_request')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const scheduleRun = new PipelineRunBuilder()
      .withId('run-schedule')
      .withPath(PIPELINE)
      .withEvent('schedule')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([pushRun, pullRequestRun, scheduleRun])
      .build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({ testTargets: [TARGET] })
    );

    const report = await service.detectTestSuiteDuration({ event: 'push,pull_request' });

    expect(report.matched).toHaveLength(1);
    expect(report.matched[0].item.runs).toBe(2);
  });

  it('restricts the flaky test history to the requested events', async () => {
    const pushRun = new PipelineRunBuilder()
      .withId('run-push')
      .withNumber(1)
      .withPath(PIPELINE)
      .withEvent('push')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('success').build()])
          .build(),
      ])
      .build();
    const pullRequestRun = new PipelineRunBuilder()
      .withId('run-pr')
      .withNumber(2)
      .withPath(PIPELINE)
      .withEvent('pull_request')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();
    const scheduleRun = new PipelineRunBuilder()
      .withId('run-schedule')
      .withNumber(3)
      .withPath(PIPELINE)
      .withEvent('schedule')
      .withJobs([
        new PipelineJobBuilder()
          .withName(TARGET.job)
          .withSteps([new PipelineStepBuilder().withName('unit').withConclusion('failure').build()])
          .build(),
      ])
      .build();
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([pushRun, pullRequestRun, scheduleRun])
      .build();
    const service = new PipelinesDetectorService(
      repository,
      new EnvironmentConfiguration({ testTargets: [TARGET] })
    );

    const report = await service.detectFlakyTests({ event: 'push,pull_request', minRuns: 2 });

    expect(report.matched).toHaveLength(1);
    expect(report.matched[0].item).toMatchObject({
      jobName: TARGET.job,
      stepName: 'unit',
      runs: 2,
      failures: 1,
    });
  });
});
