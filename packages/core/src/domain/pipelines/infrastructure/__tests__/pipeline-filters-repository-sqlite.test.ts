import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Logger } from '@smmachine/utils';
import { EnvironmentConfiguration, RepositoryFactory } from '../../../../infrastructure';
import type {
  WorkflowJobJsonResponse,
  WorkflowJsonResponse,
} from '../../../../providers/github/github-response-types';
import {
  PipelineGitHubJobBuilder,
  PipelineGitHubRunBuilder,
} from '../../../../test/github/github-builders';
import type { PipelineFilterOptions } from '../../repositories/pipeline-filters-repository';
import { PipelineFiltersSqliteRepository } from '../pipeline-filters-repository-sqlite';

describe('PipelineFiltersSqliteRepository', () => {
  const logger = new Logger('PipelineFiltersSqliteRepositoryTest', 'CRITICAL');
  let tempDir: string | undefined;

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  function createConfiguration(): EnvironmentConfiguration {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-pipeline-filters-'));
    return new EnvironmentConfiguration({
      storeData: tempDir,
      gitProvider: 'github',
      githubRepository: 'owner/repo',
    });
  }

  async function seedPipelines(
    config: EnvironmentConfiguration,
    runs: WorkflowJsonResponse[],
    jobs: WorkflowJobJsonResponse[]
  ): Promise<void> {
    await RepositoryFactory.create<WorkflowJsonResponse>(
      RepositoryFactory.getPipelineRunsRepositoryPath(config),
      logger,
      config
    ).saveAll(runs);
    await RepositoryFactory.create<WorkflowJobJsonResponse>(
      RepositoryFactory.getPipelineJobsRepositoryPath(config),
      logger,
      config
    ).saveAll(jobs);
  }

  it('loads distinct filter options from SQLite without loading payloads', async () => {
    const config = createConfiguration();
    await seedPipelines(
      config,
      [
        {
          ...new PipelineGitHubRunBuilder()
            .id('run-1')
            .name('CI')
            .status('completed')
            .conclusion('success')
            .branch('main')
            .path('.github/workflows/ci.yml')
            .build(),
          event: 'push',
        },
        {
          ...new PipelineGitHubRunBuilder()
            .id('run-2')
            .name('Deploy')
            .status('queued')
            .conclusion('')
            .branch('release')
            .path('.github/workflows/deploy.yml')
            .build(),
          event: 'workflow_dispatch',
        },
        {
          ...new PipelineGitHubRunBuilder()
            .id('run-3')
            .name('CI')
            .status('completed')
            .conclusion('success')
            .branch('main')
            .path('.github/workflows/ci.yml')
            .build(),
          event: 'push',
        },
      ],
      [
        new PipelineGitHubJobBuilder().id('job-1').runId('run-1').name('build').build(),
        new PipelineGitHubJobBuilder().id('job-2').runId('run-1').name('test').build(),
        new PipelineGitHubJobBuilder().id('job-3').runId('run-2').name('deploy').build(),
      ]
    );
    const optionsRepository = RepositoryFactory.create<PipelineFilterOptions>(
      `${config.getPathFromGitProvider()}/pipeline-filter-options.json`,
      logger,
      config
    );
    const repository = new PipelineFiltersSqliteRepository(config, optionsRepository);

    const options = await repository.loadOptions();

    expect(options.workflows).toEqual([
      { name: 'CI', path: '.github/workflows/ci.yml' },
      { name: 'Deploy', path: '.github/workflows/deploy.yml' },
    ]);
    expect(options.statuses).toEqual(['completed', 'queued']);
    expect(options.conclusions).toEqual(['success']);
    expect(options.branches).toEqual(['main', 'release']);
    expect(options.events).toEqual(['push', 'workflow_dispatch']);
    expect(options.jobs).toEqual([
      { name: 'build', id: 'build' },
      { name: 'deploy', id: 'deploy' },
      { name: 'test', id: 'test' },
    ]);
    expect(options.jobsByWorkflowPath).toEqual({
      '.github/workflows/ci.yml': [
        { name: 'build', id: 'build' },
        { name: 'test', id: 'test' },
      ],
      '.github/workflows/deploy.yml': [{ name: 'deploy', id: 'deploy' }],
    });
    expect(await optionsRepository.load()).toEqual(options);
  });

  it('filters job options by workflow path without loading hydrated pipelines', async () => {
    const config = createConfiguration();
    await seedPipelines(
      config,
      [
        new PipelineGitHubRunBuilder()
          .id('run-1')
          .name('CI')
          .path('.github/workflows/ci.yml')
          .build(),
        new PipelineGitHubRunBuilder()
          .id('run-2')
          .name('Deploy')
          .path('.github/workflows/deploy.yml')
          .build(),
      ],
      [
        new PipelineGitHubJobBuilder().id('job-1').runId('run-1').name('build').build(),
        new PipelineGitHubJobBuilder().id('job-2').runId('run-2').name('deploy').build(),
      ]
    );
    const optionsRepository = RepositoryFactory.create<PipelineFilterOptions>(
      `${config.getPathFromGitProvider()}/pipeline-filter-options.json`,
      logger,
      config
    );
    const repository = new PipelineFiltersSqliteRepository(config, optionsRepository);

    const options = await repository.loadOptions({
      workflowPath: '.github/workflows/deploy.yml',
    });

    expect(options.jobs).toEqual([{ name: 'deploy', id: 'deploy' }]);
  });

  it('ignores jobs whose run is not part of the pipeline runs namespace', async () => {
    const config = createConfiguration();
    await seedPipelines(
      config,
      [
        new PipelineGitHubRunBuilder()
          .id('run-1')
          .name('CI')
          .path('.github/workflows/ci.yml')
          .build(),
      ],
      [
        new PipelineGitHubJobBuilder().id('job-1').runId('run-1').name('build').build(),
        new PipelineGitHubJobBuilder().id('job-orphan').runId('run-missing').name('orphan').build(),
      ]
    );
    const optionsRepository = RepositoryFactory.create<PipelineFilterOptions>(
      `${config.getPathFromGitProvider()}/pipeline-filter-options.json`,
      logger,
      config
    );
    const repository = new PipelineFiltersSqliteRepository(config, optionsRepository);

    const options = await repository.loadOptions();

    expect(options.jobs).toEqual([{ name: 'build', id: 'build' }]);
    expect(options.jobsByWorkflowPath).toEqual({
      '.github/workflows/ci.yml': [{ name: 'build', id: 'build' }],
    });
  });
});
