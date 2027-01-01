import { describe, expect, it } from 'vitest';
import { PipelineJobBuilder, PipelineRunBuilder } from '../../domain';
import { PipelinesRepositoryBuilder } from '../repository-builders';

function createRun(
  id: string,
  options: {
    status?: string;
    conclusion?: string;
    branch?: string;
    path?: string;
    event?: string;
    createdAt?: string;
    jobs?: ReturnType<PipelineJobBuilder['build']>[];
  } = {}
) {
  return new PipelineRunBuilder()
    .withId(id)
    .withNumber(1)
    .withStatus(options.status ?? 'completed')
    .withConclusion(options.conclusion ?? 'success')
    .withBranch(options.branch ?? 'main')
    .withPath(options.path ?? '.github/workflows/ci.yml')
    .withEvent(options.event ?? 'push')
    .withCreatedAt(options.createdAt ?? '2025-01-01T10:00:00Z')
    .withUpdatedAt('2025-01-01T10:10:00Z')
    .withCompletedAt(options.createdAt ?? '2025-01-01T10:10:00Z')
    .withJobs(options.jobs)
    .build();
}

describe('PipelinesRepositoryBuilder', () => {
  it('filters runs by date range, workflow path, branch, status, conclusion and event', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        createRun('run-a', {
          status: 'completed',
          conclusion: 'success',
          branch: 'main',
          path: '.github/workflows/ci.yml',
          event: 'push',
          createdAt: '2025-01-01T10:00:00Z',
        }),
        createRun('run-b', {
          status: 'in_progress',
          conclusion: 'failure',
          branch: 'develop',
          path: '.github/workflows/release.yml',
          event: 'pull_request',
          createdAt: '2025-01-02T10:00:00Z',
        }),
      ])
      .build();

    const byDate = await repository.loadPipelines({
      startDate: '2025-01-02',
      endDate: '2025-01-02',
    });
    const byWorkflow = await repository.loadPipelines({
      workflowPath: '.github/workflows/ci.yml',
    });
    const byBranch = await repository.loadPipelines({ targetBranch: 'develop' });
    const byStatus = await repository.loadPipelines({ status: 'in_progress' });
    const byConclusion = await repository.loadPipelines({ conclusion: 'failure' });
    const byEvent = await repository.loadPipelines({ event: 'push' });

    expect(byDate).toHaveLength(1);
    expect(byDate[0].id).toBe('run-b');
    expect(byWorkflow).toHaveLength(1);
    expect(byWorkflow[0].id).toBe('run-a');
    expect(byBranch).toHaveLength(1);
    expect(byBranch[0].id).toBe('run-b');
    expect(byStatus).toHaveLength(1);
    expect(byStatus[0].id).toBe('run-b');
    expect(byConclusion).toHaveLength(1);
    expect(byConclusion[0].id).toBe('run-b');
    expect(byEvent).toHaveLength(1);
    expect(byEvent[0].id).toBe('run-a');
  });

  it('filters jobs by jobName and jobConclusion and drops runs without matching jobs', async () => {
    const repository = new PipelinesRepositoryBuilder()
      .withPipelineRuns([
        createRun('run-with-test', {
          jobs: [
            new PipelineJobBuilder()
              .withId('job-build')
              .withName('build')
              .withConclusion('success')
              .build(),
            new PipelineJobBuilder()
              .withId('job-test')
              .withName('test')
              .withConclusion('failure')
              .build(),
          ],
        }),
        createRun('run-without-test', {
          jobs: [
            new PipelineJobBuilder()
              .withId('job-build-2')
              .withName('build')
              .withConclusion('failure')
              .build(),
          ],
        }),
      ])
      .build();

    const byName = await repository.loadPipelines({ jobName: 'test' });
    const byConclusion = await repository.loadPipelines({ jobConclusion: 'success' });
    const byBoth = await repository.loadPipelines({
      jobName: 'build',
      jobConclusion: 'failure',
    });

    expect(byName).toHaveLength(1);
    expect(byName[0].id).toBe('run-with-test');
    expect(byName[0].jobs).toHaveLength(1);
    expect(byName[0].jobs?.[0].name).toBe('test');
    expect(byConclusion).toHaveLength(1);
    expect(byConclusion[0].id).toBe('run-with-test');
    expect(byBoth).toHaveLength(1);
    expect(byBoth[0].id).toBe('run-without-test');
  });

  it('clones jobs by default and strips jobs when includeJobs is false', async () => {
    const job = new PipelineJobBuilder().withId('job-1').withName('test').build();
    const sourceRun = createRun('run-1', { jobs: [job] });
    const repository = new PipelinesRepositoryBuilder().withPipelineRuns([sourceRun]).build();

    const clones = await repository.loadPipelines();
    const withoutJobs = await repository.loadPipelines({ includeJobs: false });

    expect(clones).toHaveLength(1);
    expect(clones[0].jobs).toHaveLength(1);
    expect(clones[0].jobs).not.toBe(sourceRun.jobs);
    expect(withoutJobs).toHaveLength(1);
    expect(withoutJobs[0].jobs).toBeUndefined();
  });
});
