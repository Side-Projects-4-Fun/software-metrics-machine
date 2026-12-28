import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Logger } from '@smmachine/utils';
import {
  collectSqliteDatabaseStats,
  collectSqliteStats,
  resolveSqliteDatabasePaths,
  SqliteRepository,
} from '..';

type TestRecord = {
  id: number;
  name: string;
};

describe('sqlite inspection', () => {
  const logger = new Logger('SqliteInspectionTest', 'CRITICAL');
  let tempDir: string | undefined;

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  function createTempDir(): string {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-sqlite-inspection-'));
    return tempDir;
  }

  async function seedDatabase(
    dbPath: string,
    namespace: string,
    records: TestRecord[]
  ): Promise<void> {
    await new SqliteRepository<TestRecord>(dbPath, namespace, logger).saveAll(records);
  }

  it('resolves an explicit smm.sqlite file path', async () => {
    const dbPath = join(createTempDir(), 'smm.sqlite');
    await seedDatabase(dbPath, 'records.json', [{ id: 1, name: 'first' }]);

    expect(resolveSqliteDatabasePaths(dbPath)).toEqual([dbPath]);
  });

  it('resolves the smm.sqlite file inside a project data directory', async () => {
    const projectDir = createTempDir();
    const dbPath = join(projectDir, 'smm.sqlite');
    await seedDatabase(dbPath, 'records.json', [{ id: 1, name: 'first' }]);

    expect(resolveSqliteDatabasePaths(projectDir)).toEqual([dbPath]);
  });

  it('scans every project database below a store root', async () => {
    const storeRoot = createTempDir();
    const firstDbPath = join(storeRoot, 'github_a_one', 'smm.sqlite');
    const secondDbPath = join(storeRoot, 'github_b_two', 'smm.sqlite');
    await seedDatabase(firstDbPath, 'records.json', [{ id: 1, name: 'first' }]);
    await seedDatabase(secondDbPath, 'records.json', [{ id: 2, name: 'second' }]);

    expect(resolveSqliteDatabasePaths(storeRoot)).toEqual([firstDbPath, secondDbPath]);
  });

  it('uses SMM_STORE_DATA_AT when no target path is provided', async () => {
    const storeRoot = createTempDir();
    const dbPath = join(storeRoot, 'github_a_one', 'smm.sqlite');
    await seedDatabase(dbPath, 'records.json', [{ id: 1, name: 'first' }]);

    expect(resolveSqliteDatabasePaths(undefined, storeRoot)).toEqual([dbPath]);
  });

  it('throws when neither a path nor SMM_STORE_DATA_AT is available', () => {
    expect(() => resolveSqliteDatabasePaths(undefined, undefined)).toThrow(
      'Set SMM_STORE_DATA_AT or pass a data directory to inspect.'
    );
  });

  it('throws when the explicit path does not contain a database', () => {
    const targetPath = join(createTempDir(), 'missing');

    expect(() => resolveSqliteDatabasePaths(targetPath)).toThrow('No smm.sqlite database found at');
  });

  it('throws when a store root has no project databases', () => {
    const storeRoot = createTempDir();

    expect(() => resolveSqliteDatabasePaths(storeRoot)).toThrow(
      `No smm.sqlite database found under ${storeRoot}`
    );
  });

  it('collects table and namespace stats for a database', async () => {
    const dbPath = join(createTempDir(), 'smm.sqlite');
    await seedDatabase(dbPath, 'a-small.json', [{ id: 1, name: 'a' }]);
    await seedDatabase(dbPath, 'b-large.json', [{ id: 2, name: 'x'.repeat(120) }]);

    const report = collectSqliteDatabaseStats(dbPath);
    const repositoryTable = report.tables.find((table) => table.name === 'repository_records');

    expect(report.database).toBe(dbPath);
    expect(report.fileSizeBytes).toBeGreaterThan(0);
    expect(repositoryTable).toBeDefined();
    expect(repositoryTable?.rows).toBe(2);
    expect(repositoryTable?.payloadBytes).toBeGreaterThan(120);
    expect(repositoryTable?.namespaces.length).toBe(2);
    expect(repositoryTable?.namespaces[0]).toMatchObject({ namespace: 'b-large.json', rows: 1 });
    expect(repositoryTable?.namespaces[1]).toMatchObject({ namespace: 'a-small.json', rows: 1 });
  });

  it('collects stats for every database found at the target', async () => {
    const storeRoot = createTempDir();
    const firstDbPath = join(storeRoot, 'github_a_one', 'smm.sqlite');
    const secondDbPath = join(storeRoot, 'github_b_two', 'smm.sqlite');
    await seedDatabase(firstDbPath, 'records.json', [{ id: 1, name: 'first' }]);
    await seedDatabase(secondDbPath, 'records.json', [{ id: 2, name: 'second' }]);

    const reports = collectSqliteStats(storeRoot);

    expect(reports).toHaveLength(2);
    expect(reports[0].database).toBe(firstDbPath);
    expect(reports[1].database).toBe(secondDbPath);
  });
});
