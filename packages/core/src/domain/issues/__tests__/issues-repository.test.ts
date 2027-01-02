import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it, vi } from 'vitest';
import { CachedIssuesRepository } from '../../../domain/issues/issues-repository';
import { IssuesFetchRepository } from '../../../providers/issues-fetch-repository';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';
import { TestConfigurationBuilder } from '../../../test/domain/configuration-builder';
import { TimeZoneProvider } from '../../../infrastructure/timezone-provider';
import type { Issue, IssueComment } from '../../../domain-types';
import type { EnvironmentConfiguration } from '../../../infrastructure/configuration';
import { RepositoryFactory } from '../../../infrastructure/repository-factory';
import { IssueBuilder, IssueCommentBuilder } from '../../../test/domain/domain-builders';
import { IssuesClientBuilder } from '../../../test/repositories/issues-client-builder';

function createSqliteConfig(baseDir: string): EnvironmentConfiguration {
  return new TestConfigurationBuilder().withBaseDirectory(baseDir).build();
}

async function seedIssues(baseDir: string, issues: Issue[]): Promise<void> {
  const config = createSqliteConfig(baseDir);
  const repo = RepositoryFactory.create<Issue>(
    `${baseDir}/issues.json`,
    new MockLoggerBuilder().build(),
    config
  );
  await repo.saveAll(issues);
}

async function seedComments(baseDir: string, comments: IssueComment[]): Promise<void> {
  const config = createSqliteConfig(baseDir);
  const repo = RepositoryFactory.create<IssueComment>(
    `${baseDir}/comments.json`,
    new MockLoggerBuilder().build(),
    config
  );
  await repo.saveAll(comments);
}

describe('IssuesRepository', () => {
  const logger = new MockLoggerBuilder().build();
  const timeZoneProvider = new TimeZoneProvider('UTC');

  describe('refreshIssues', () => {
    it('incremental update with a non-empty cache fetches issues updated after the latest cached date and merges them', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-incr-'));
      const cachedIssues = [
        new IssueBuilder()
          .withId('1')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .build(),
        new IssueBuilder()
          .withId('2')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-05-05T00:00:00.000Z')
          .build(),
      ];
      await seedIssues(cacheDir, cachedIssues);

      const freshIssue = new IssueBuilder()
        .withId('3')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-05-20T00:00:00.000Z')
        .build();
      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue([freshIssue]);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchIssues({ incrementalUpdate: true });

      expect(fetchIssues).toHaveBeenCalledWith({
        startDate: '2026-05-05T00:00:00.000Z',
        endDate: undefined,
        status: undefined,
        labels: undefined,
      });

      expect(result).toHaveLength(3);
      expect(result.map((issue) => issue.id).sort()).toEqual(['1', '2', '3']);
    });

    it('incremental update uses updatedAt as the cursor when present', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-incr-updated-'));
      await seedIssues(cacheDir, [
        new IssueBuilder()
          .withId('1')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .withUpdatedAt('2026-05-20T00:00:00.000Z')
          .build(),
      ]);

      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue([]);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      await repository.fetchIssues({ incrementalUpdate: true });

      expect(fetchIssues).toHaveBeenCalledWith({
        startDate: '2026-05-20T00:00:00.000Z',
        endDate: undefined,
        status: undefined,
        labels: undefined,
      });
    });

    it('incremental update with an empty cache falls through to a plain fetch', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-incr-empty-'));
      const fresh = [
        new IssueBuilder()
          .withId('1')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-04-15T00:00:00.000Z')
          .build(),
      ];
      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue(fresh);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const options = { incrementalUpdate: true };
      const result = await repository.fetchIssues(options);

      expect(fetchIssues).toHaveBeenCalledWith({
        startDate: undefined,
        endDate: undefined,
        status: undefined,
        labels: undefined,
      });
      expect(result).toEqual(fresh);
    });

    it('manual date range with a non-empty cache fetches for that range and merges with the cache', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-range-'));
      const cachedIssue = new IssueBuilder()
        .withId('1')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-04-01T00:00:00.000Z')
        .build();
      await seedIssues(cacheDir, [cachedIssue]);

      const freshIssue = new IssueBuilder()
        .withId('2')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-04-15T00:00:00.000Z')
        .build();
      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue([freshIssue]);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchIssues({
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2026-04-30T00:00:00.000Z',
      });

      expect(fetchIssues).toHaveBeenCalledWith({
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2026-04-30T00:00:00.000Z',
        status: undefined,
        labels: undefined,
      });
      expect(result).toHaveLength(2);
      expect(result.map((issue) => issue.id).sort()).toEqual(['1', '2']);
    });

    it('applies exact datetime filters after merging cached and fresh issues', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-datetime-range-'));
      const beforeRange = new IssueBuilder()
        .withId('1')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-04-01T07:00:00.000Z')
        .build();
      const cachedInRange = new IssueBuilder()
        .withId('2')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-04-01T08:00:00.000Z')
        .build();
      await seedIssues(cacheDir, [beforeRange, cachedInRange]);

      const freshInRange = new IssueBuilder()
        .withId('3')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-04-01T16:00:00.000Z')
        .build();
      const afterRange = new IssueBuilder()
        .withId('4')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-04-01T18:00:00.000Z')
        .build();
      const issuesClient = new IssuesClientBuilder().build();
      vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue([freshInRange, afterRange]);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchIssues({
        startDate: '2026-04-01T08:30:00+01:00',
        endDate: '2026-04-01T17:45:00+01:00',
      });

      expect(result.map((issue) => issue.id).sort()).toEqual(['2', '3']);
    });

    it('manual date range with an empty cache falls through to a plain fetch', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-range-empty-'));
      const fresh = [
        new IssueBuilder()
          .withId('1')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-04-15T00:00:00.000Z')
          .build(),
      ];
      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue(fresh);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const options = {
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2026-04-30T00:00:00.000Z',
      };
      const result = await repository.fetchIssues(options);

      expect(fetchIssues).toHaveBeenCalledWith({
        startDate: options.startDate,
        endDate: options.endDate,
        labels: undefined,
        status: undefined,
      });
      expect(result).toEqual(fresh);
    });

    it('returns cached issues directly without fetching when no date range or incremental flag is set', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-cache-hit-'));
      const cachedIssues = [
        new IssueBuilder()
          .withId('1')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .build(),
        new IssueBuilder()
          .withId('2')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .build(),
      ];
      await seedIssues(cacheDir, cachedIssues);

      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues');

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchIssues();

      expect(fetchIssues).not.toHaveBeenCalled();
      expect(result).toEqual(cachedIssues);
    });

    it('forceRefresh does NOT bypass the incremental branch when incrementalUpdate is also set on a non-empty cache', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-force-incr-'));
      const cachedIssue = new IssueBuilder()
        .withId('1')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-05-01T00:00:00.000Z')
        .build();
      await seedIssues(cacheDir, [cachedIssue]);

      const freshIssue = new IssueBuilder()
        .withId('2')
        .withKey('PROJ-1')
        .withStatus('Open')
        .withCreatedAt('2026-06-01T00:00:00.000Z')
        .build();
      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue([freshIssue]);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchIssues({
        incrementalUpdate: true,
        forceRefresh: true,
      });

      expect(fetchIssues).toHaveBeenCalledWith({
        startDate: '2026-05-01T00:00:00.000Z',
        endDate: undefined,
        status: undefined,
        labels: undefined,
      });
      expect(result).toHaveLength(2);
      expect(result.map((issue) => issue.id).sort()).toEqual(['1', '2']);
    });

    it('merging by id: the incoming fresh issue wins over the stale cached issue on collision', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-merge-collision-'));
      const cachedIssue = new IssueBuilder()
        .withId('1')
        .withKey('PROJ-1')
        .withCreatedAt('2026-05-01T00:00:00.000Z')
        .withStatus('Open')
        .withTitle('Stale title')
        .build();
      await seedIssues(cacheDir, [cachedIssue]);

      const incomingIssue = new IssueBuilder()
        .withId('1')
        .withKey('PROJ-1')
        .withCreatedAt('2026-05-01T00:00:00.000Z')
        .withStatus('Done')
        .withTitle('Updated title')
        .build();
      const issuesClient = new IssuesClientBuilder().build();
      vi.spyOn(issuesClient, 'fetchIssues').mockResolvedValue([incomingIssue]);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchIssues({ incrementalUpdate: true });

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('Done');
      expect(result[0].title).toBe('Updated title');
    });

    it('filters cached issues by label', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-labels-'));
      await seedIssues(cacheDir, [
        new IssueBuilder()
          .withId('1')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .withLabels(['backend'])
          .build(),
        new IssueBuilder()
          .withId('2')
          .withKey('PROJ-1')
          .withStatus('Open')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .withLabels(['frontend'])
          .build(),
      ]);

      const issuesClient = new IssuesClientBuilder().build();
      const fetchIssues = vi.spyOn(issuesClient, 'fetchIssues');

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchIssues({ labels: ['BACKEND'] });

      expect(fetchIssues).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('1');
    });
  });

  describe('read-only repository', () => {
    it('returns cached issues filtered by status, labels and date without any client', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-read-'));
      await seedIssues(cacheDir, [
        new IssueBuilder()
          .withId('1')
          .withKey('PROJ-1')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .withStatus('Open')
          .withLabels(['backend'])
          .build(),
        new IssueBuilder()
          .withId('2')
          .withKey('PROJ-1')
          .withCreatedAt('2026-06-01T00:00:00.000Z')
          .withStatus('Done')
          .withLabels(['frontend'])
          .build(),
      ]);

      const repository = new CachedIssuesRepository(
        'jira',
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.getIssues({
        startDate: '2026-04-01',
        endDate: '2026-05-31',
        status: 'open',
        labels: ['BACKEND'],
      });

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('1');
    });

    it('returns an empty list when the issue cache is empty', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-issues-read-empty-'));
      const repository = new CachedIssuesRepository(
        'github',
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.getIssues({ startDate: '2026-01-01' });

      expect(result).toEqual([]);
    });

    it('returns cached comments filtered by issue and window without any client', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-comments-read-'));
      await seedComments(cacheDir, [
        new IssueCommentBuilder()
          .withId('comment-1')
          .withIssueKey('PROJ-1')
          .withCreatedAt('2026-05-10T00:00:00.000Z')
          .build(),
        new IssueCommentBuilder()
          .withId('comment-2')
          .withIssueKey('PROJ-1')
          .withCreatedAt('2026-04-01T00:00:00.000Z')
          .build(),
        new IssueCommentBuilder()
          .withId('comment-3')
          .withIssueKey('PROJ-2')
          .withCreatedAt('2026-05-10T00:00:00.000Z')
          .build(),
      ]);

      const repository = new CachedIssuesRepository(
        'jira',
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.getComments({
        issueKey: 'PROJ-1',
        startDate: '2026-05-01',
        endDate: '2026-05-31',
      });

      expect(result.map((comment) => comment.id)).toEqual(['comment-1']);
    });
  });

  describe('fetchComments', () => {
    it('fetches and caches comments for a single issue', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-comments-issue-'));
      const fetched = [new IssueCommentBuilder().withId('comment-1').build()];
      const issuesClient = new IssuesClientBuilder().build();
      const fetchComments = vi.spyOn(issuesClient, 'fetchComments').mockResolvedValue(fetched);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchComments({ issueKey: 'PROJ-1' });

      expect(fetchComments).toHaveBeenCalledWith({ issueKey: 'PROJ-1' });
      expect(result).toEqual(fetched);
    });

    it('returns cached comments for a single issue without fetching', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-comments-cache-'));
      const cached = [new IssueCommentBuilder().withId('comment-1').build()];
      await seedComments(cacheDir, cached);

      const issuesClient = new IssuesClientBuilder().build();
      const fetchComments = vi.spyOn(issuesClient, 'fetchComments');

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchComments({ issueKey: 'PROJ-1' });

      expect(fetchComments).not.toHaveBeenCalled();
      expect(result).toEqual(cached);
    });

    it('forceRefresh replaces only the requested issue comments', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-comments-force-'));
      await seedComments(cacheDir, [
        new IssueCommentBuilder().withId('comment-1').withIssueKey('PROJ-1').build(),
        new IssueCommentBuilder().withId('comment-2').withIssueKey('PROJ-2').build(),
      ]);

      const fetched = [
        new IssueCommentBuilder().withId('comment-3').withIssueKey('PROJ-1').build(),
      ];
      const issuesClient = new IssuesClientBuilder().build();
      vi.spyOn(issuesClient, 'fetchComments').mockResolvedValue(fetched);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchComments({ issueKey: 'PROJ-1', forceRefresh: true });
      const otherIssue = await repository.fetchComments({ issueKey: 'PROJ-2' });

      expect(result).toEqual(fetched);
      expect(otherIssue.map((comment) => comment.id)).toEqual(['comment-2']);
    });

    it('fetches a comment window when no issue key is given', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-comments-window-'));
      const fetched = [new IssueCommentBuilder().withId('comment-1').build()];
      const issuesClient = new IssuesClientBuilder().build();
      const fetchComments = vi.spyOn(issuesClient, 'fetchComments').mockResolvedValue(fetched);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchComments({
        startDate: '2026-05-01',
        endDate: '2026-05-31',
      });

      expect(fetchComments).toHaveBeenCalledWith({
        startDate: '2026-05-01T00:00:00.000Z',
        endDate: '2026-05-31T23:59:59.999Z',
      });
      expect(result).toEqual(fetched);
    });

    it('incremental update merges new comments by id', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-comments-incr-'));
      await seedComments(cacheDir, [
        new IssueCommentBuilder()
          .withId('comment-1')
          .withCreatedAt('2026-05-01T00:00:00.000Z')
          .withUpdatedAt('2026-05-10T00:00:00.000Z')
          .build(),
      ]);

      const fetched = [
        new IssueCommentBuilder()
          .withId('comment-2')
          .withCreatedAt('2026-05-20T00:00:00.000Z')
          .withUpdatedAt('2026-05-20T00:00:00.000Z')
          .build(),
      ];
      const issuesClient = new IssuesClientBuilder().build();
      const fetchComments = vi.spyOn(issuesClient, 'fetchComments').mockResolvedValue(fetched);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchComments({ incrementalUpdate: true });

      expect(fetchComments).toHaveBeenCalledWith({
        startDate: '2026-05-10T00:00:00.000Z',
        endDate: undefined,
      });
      expect(result.map((comment) => comment.id).sort()).toEqual(['comment-1', 'comment-2']);
    });

    it('filters cached comments by the requested window after merging an empty fetch', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-comments-window-cache-'));
      await seedComments(cacheDir, [
        new IssueCommentBuilder()
          .withId('inside')
          .withCreatedAt('2026-05-10T00:00:00.000Z')
          .build(),
        new IssueCommentBuilder()
          .withId('outside')
          .withCreatedAt('2026-04-01T00:00:00.000Z')
          .build(),
      ]);

      const issuesClient = new IssuesClientBuilder().build();
      const fetchComments = vi.spyOn(issuesClient, 'fetchComments').mockResolvedValue([]);

      const repository = new IssuesFetchRepository(
        issuesClient,
        cacheDir,
        logger,
        timeZoneProvider,
        createSqliteConfig(cacheDir)
      );

      const result = await repository.fetchComments({
        startDate: '2026-05-01',
        endDate: '2026-05-31',
      });

      expect(fetchComments).toHaveBeenCalledWith({
        startDate: '2026-05-01T00:00:00.000Z',
        endDate: '2026-05-31T23:59:59.999Z',
      });
      expect(result.map((comment) => comment.id)).toEqual(['inside']);
    });
  });
});
