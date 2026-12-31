import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { Logger } from '@smmachine/utils';
import { EnvironmentConfiguration, RepositoryFactory } from '../../../../infrastructure';
import { CommitBuilder } from '../../../../test/domain/domain-builders';
import type { Commit } from '../../../../domain-types';
import type { PairingCommitQuery } from '../pairing-commits-repository';
import { PairingCommitsSqliteRepository } from '../pairing-commits-repository-sqlite';

describe('PairingCommitsSqliteRepository', () => {
  const logger = new Logger('PairingCommitsSqliteRepositoryTest', 'CRITICAL');
  let tempDir: string | undefined;

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  function createConfiguration(): EnvironmentConfiguration {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-pairing-commits-'));
    return new EnvironmentConfiguration({
      storeData: tempDir,
      gitProvider: 'github',
      githubRepository: 'owner/repo',
    });
  }

  async function seedCommits(config: EnvironmentConfiguration, commits: Commit[]): Promise<void> {
    await RepositoryFactory.create<Commit>(
      `${config.getGitPath()}/commits.json`,
      logger,
      config
    ).saveAll(commits);
  }

  async function collectCommits(
    repository: PairingCommitsSqliteRepository,
    query?: PairingCommitQuery
  ): Promise<Commit[]> {
    const commits: Commit[] = [];
    for await (const commit of repository.iterateCommits(query)) {
      commits.push(commit);
    }
    return commits;
  }

  it('streams commit metadata from columns without parsing the payload', async () => {
    const config = createConfiguration();
    await seedCommits(config, [
      new CommitBuilder()
        .withHash('h1')
        .withAuthor('Alice')
        .withSubject('Subject one')
        .withMessage('Message one')
        .withTimestamp('2024-01-01T10:00:00Z')
        .withCoAuthors(['Bob'])
        .build(),
      new CommitBuilder()
        .withHash('h2')
        .withAuthor('Bob')
        .withTimestamp('2024-01-02T10:00:00Z')
        .withCoAuthors(['Alice'])
        .build(),
    ]);
    const dbPath = RepositoryFactory.getSqliteDatabasePath(config);
    const db = new DatabaseSync(dbPath);
    try {
      db.exec("UPDATE commits SET payload = '{invalid-json'");
    } finally {
      db.close();
    }

    const commits = await collectCommits(new PairingCommitsSqliteRepository(config));

    expect(commits).toHaveLength(2);
    expect(commits[0]).toMatchObject({
      hash: 'h1',
      author: 'Alice',
      subject: 'Subject one',
      msg: 'Message one',
      timestamp: '2024-01-01T10:00:00Z',
      coAuthors: ['Bob'],
    });
    expect(commits[1]).toMatchObject({
      hash: 'h2',
      author: 'Bob',
      timestamp: '2024-01-02T10:00:00Z',
      coAuthors: ['Alice'],
    });
  });

  it('filters commits by start and end boundaries across timezone offsets', async () => {
    const config = createConfiguration();
    await seedCommits(config, [
      new CommitBuilder().withHash('h1').withTimestamp('2024-01-01T10:00:00Z').build(),
      new CommitBuilder().withHash('h2').withTimestamp('2024-01-02T10:00:00+02:00').build(),
      new CommitBuilder().withHash('h3').withTimestamp('2024-01-03T10:00:00Z').build(),
    ]);

    const commits = await collectCommits(new PairingCommitsSqliteRepository(config), {
      startBoundary: '2024-01-02T00:00:00.000Z',
      endBoundary: '2024-01-02T23:59:59.999Z',
    });

    expect(commits).toHaveLength(1);
    expect(commits[0].hash).toBe('h2');
  });

  it('filters commits by selected and excluded authors case-insensitively', async () => {
    const config = createConfiguration();
    await seedCommits(config, [
      new CommitBuilder().withHash('h1').withAuthor('Alice').build(),
      new CommitBuilder().withHash('h2').withAuthor('Bob').build(),
      new CommitBuilder().withHash('h3').withAuthor('Carol').build(),
    ]);

    const commits = await collectCommits(new PairingCommitsSqliteRepository(config), {
      selectedAuthors: ['alice', 'carol'],
      excludedAuthors: ['carol'],
    });

    expect(commits).toHaveLength(1);
    expect(commits[0].hash).toBe('h1');
  });

  it('returns undefined co-authors for missing or invalid co-author JSON', async () => {
    const config = createConfiguration();
    await seedCommits(config, [
      new CommitBuilder().withHash('h1').withCoAuthors(['Bob']).build(),
      new CommitBuilder().withHash('h2').withCoAuthors(['Bob']).build(),
    ]);
    const dbPath = RepositoryFactory.getSqliteDatabasePath(config);
    const db = new DatabaseSync(dbPath);
    try {
      db.prepare('UPDATE commits SET co_authors_json = ? WHERE hash = ?').run('not-json', 'h1');
      db.prepare('UPDATE commits SET co_authors_json = NULL WHERE hash = ?').run('h2');
    } finally {
      db.close();
    }

    const commits = await collectCommits(new PairingCommitsSqliteRepository(config));

    expect(commits).toHaveLength(2);
    expect(commits[0].coAuthors).toBeUndefined();
    expect(commits[1].coAuthors).toBeUndefined();
  });
});
