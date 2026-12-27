import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PipelineGitHubJobBuilder } from '../../../test/github/github-builders';
import { InMemoryRepository } from '../../../test/repositories/in-memory-repository';
import type { WorkflowJobJsonResponse, WorkflowJsonResponse } from '../github-response-types';
import { PipelinesJobFetchRepository } from '../pipelines-job-fetch-repository';
import type { GithubWorkflowJobClient } from '../workflow-types';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';
import { TestConfigurationBuilder } from '../../../test/domain/configuration-builder';

const LARGE_DATASET_SIZE = 200_000;

describe('Fetch jobs pipeline repository - large cached dataset', () => {
  let tempDir: string;
  let configuration: ReturnType<TestConfigurationBuilder['build']>;
  let pipelineJobsRepository: InMemoryRepository<WorkflowJobJsonResponse>;
  const logger = new MockLoggerBuilder().build();

  beforeEach((): void => {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-jobs-large-cache-'));
    configuration = new TestConfigurationBuilder().withGetPathFromGitProvider(tempDir).build();
    pipelineJobsRepository = new InMemoryRepository<WorkflowJobJsonResponse>();
  });

  afterEach((): void => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  const createRepository = (
    githubWorkflowClient: GithubWorkflowJobClient
  ): PipelinesJobFetchRepository => {
    return new PipelinesJobFetchRepository(
      configuration,
      githubWorkflowClient,
      new InMemoryRepository<WorkflowJsonResponse>(),
      pipelineJobsRepository,
      undefined,
      logger
    );
  };

  it('should resolve the latest completion date without overflowing the call stack', async () => {
    const cachedJob = new PipelineGitHubJobBuilder()
      .id('job-cached')
      .runId('run-old')
      .completedAt('2026-05-05T00:02:00Z')
      .build();
    const largeCache = Array.from({ length: LARGE_DATASET_SIZE }, () => cachedJob);
    await pipelineJobsRepository.saveAll(largeCache);

    const fetchJobsPage = vi.fn();
    const repository = createRepository({ fetchJobsPage });

    const jobs = await repository.fetchJobs({ incrementalUpdate: true });

    expect(fetchJobsPage).not.toHaveBeenCalled();
    expect(jobs).toHaveLength(1);
    expect(logger.info).toHaveBeenCalledWith(
      expect.stringContaining(
        'Incremental update: fetching jobs for runs after 2026-05-05T00:02:00.000Z'
      )
    );
  });
});
