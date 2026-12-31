import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Logger } from '@smmachine/utils';
import { EnvironmentConfiguration, RepositoryFactory } from '../../../infrastructure';
import {
  PullRequestCommentJsonResponseBuilder,
  PullRequestJsonResponseBuilder,
} from '../../../test/github/github-builders';
import type {
  PullRequestCommentJsonResponse,
  PullRequestJsonResponse,
} from '../../../providers/github/github-response-types';
import type { ChangeRequestFilterOptions } from '../repositories/change-request-filters-repository';
import { ChangeRequestFiltersRepository } from '../repositories/change-request-filters-repository';

describe('ChangeRequestFiltersRepository', () => {
  const logger = new Logger('ChangeRequestFiltersRepositoryTest', 'CRITICAL');
  let tempDir: string | undefined;

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  function createConfiguration(): EnvironmentConfiguration {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-cr-filters-'));
    return new EnvironmentConfiguration({
      storeData: tempDir,
      gitProvider: 'github',
      githubRepository: 'owner/repo',
    });
  }

  async function seedChangeRequests(
    config: EnvironmentConfiguration,
    changeRequests: PullRequestJsonResponse[],
    comments: PullRequestCommentJsonResponse[]
  ): Promise<void> {
    await RepositoryFactory.create<PullRequestJsonResponse>(
      `${config.getPathFromGitProvider()}/prs.json`,
      logger,
      config
    ).saveAll(changeRequests);
    await RepositoryFactory.create<PullRequestCommentJsonResponse>(
      `${config.getPathFromGitProvider()}/pr-comments.json`,
      logger,
      config
    ).saveAll(comments);
  }

  it('loads distinct authors, labels, and commenters with SQL queries and caches authors and labels', async () => {
    const config = createConfiguration();
    await seedChangeRequests(
      config,
      [
        new PullRequestJsonResponseBuilder()
          .withId('1')
          .withAuthor('alice')
          .withLabels([
            {
              id: '1',
              node_id: '',
              url: '',
              name: 'bug',
              color: '',
              default: false,
              description: '',
            },
          ])
          .build(),
        new PullRequestJsonResponseBuilder()
          .withId('2')
          .withAuthor('bob')
          .withLabels([
            {
              id: '2',
              node_id: '',
              url: '',
              name: 'feature',
              color: '',
              default: false,
              description: '',
            },
            {
              id: '3',
              node_id: '',
              url: '',
              name: 'bug',
              color: '',
              default: false,
              description: '',
            },
          ])
          .build(),
      ],
      [
        new PullRequestCommentJsonResponseBuilder().withId(1).withAuthor('reviewer').build(),
        new PullRequestCommentJsonResponseBuilder().withId(2).withAuthor('bot').build(),
        new PullRequestCommentJsonResponseBuilder().withId(3).withAuthor('reviewer').build(),
      ]
    );
    const repository = new ChangeRequestFiltersRepository(config, logger);

    const options = await repository.loadOptions();

    expect(options).toEqual({
      authors: ['alice', 'bob'],
      commenters: ['bot', 'reviewer'],
      labels: ['bug', 'feature'],
    });

    const cachedOptions = await RepositoryFactory.create<ChangeRequestFilterOptions>(
      `${config.getPathFromGitProvider()}/pull-request-filter-options.json`,
      logger,
      config
    ).load();
    expect(cachedOptions).toEqual({
      authors: ['alice', 'bob'],
      labels: ['bug', 'feature'],
    });
  });

  it('trims values and ignores empty authors and labels', async () => {
    const config = createConfiguration();
    await seedChangeRequests(
      config,
      [
        new PullRequestJsonResponseBuilder()
          .withId('1')
          .withAuthor('  alice  ')
          .withLabels([
            {
              id: '1',
              node_id: '',
              url: '',
              name: ' bug ',
              color: '',
              default: false,
              description: '',
            },
          ])
          .build(),
        new PullRequestJsonResponseBuilder()
          .withId('2')
          .withAuthor('   ')
          .withLabels([
            {
              id: '2',
              node_id: '',
              url: '',
              name: '   ',
              color: '',
              default: false,
              description: '',
            },
          ])
          .build(),
      ],
      [new PullRequestCommentJsonResponseBuilder().withId(1).withAuthor('   ').build()]
    );
    const repository = new ChangeRequestFiltersRepository(config, logger);

    const options = await repository.loadOptions();

    expect(options).toEqual({
      authors: ['alice'],
      commenters: [],
      labels: ['bug'],
    });
  });

  it('uses cached authors and labels while reading commenters from SQLite', async () => {
    const config = createConfiguration();
    await seedChangeRequests(
      config,
      [
        new PullRequestJsonResponseBuilder()
          .withId('1')
          .withAuthor('alice')
          .withLabels([
            {
              id: '1',
              node_id: '',
              url: '',
              name: 'bug',
              color: '',
              default: false,
              description: '',
            },
          ])
          .build(),
      ],
      [new PullRequestCommentJsonResponseBuilder().withId(1).withAuthor('reviewer').build()]
    );
    await RepositoryFactory.create<ChangeRequestFilterOptions>(
      `${config.getPathFromGitProvider()}/pull-request-filter-options.json`,
      logger,
      config
    ).save({ authors: ['cached-author'], labels: ['cached-label'] });
    const repository = new ChangeRequestFiltersRepository(config, logger);

    const options = await repository.loadOptions();

    expect(options).toEqual({
      authors: ['cached-author'],
      commenters: ['reviewer'],
      labels: ['cached-label'],
    });
  });
});
