import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { MockLoggerBuilder } from '../../test/infrastructure/mock-logger-builder';
import { migrateConfiguredSqliteDatabases } from '../sqlite-migration-bootstrap';

describe('migrateConfiguredSqliteDatabases', () => {
  let storeDataDir: string | undefined;

  afterEach(() => {
    if (storeDataDir) {
      rmSync(storeDataDir, { recursive: true, force: true });
      storeDataDir = undefined;
    }
  });

  function createStoreDir(): string {
    storeDataDir = mkdtempSync(join(tmpdir(), 'smm-migration-bootstrap-'));
    return storeDataDir;
  }

  function createEnv(storeDir: string): Record<string, string | undefined> {
    return {
      SMM_STORE_DATA_AT: storeDir,
      HOME: join(storeDir, 'home'),
      XDG_CONFIG_HOME: join(storeDir, 'config'),
    };
  }

  it('migrates every configured project database', () => {
    const storeDir = createStoreDir();
    writeFileSync(
      join(storeDir, 'smm_config.json'),
      JSON.stringify({
        projects: [{ github_repository: 'org/repo-a' }, { github_repository: 'org/repo-b' }],
      }),
      'utf-8'
    );

    const paths = migrateConfiguredSqliteDatabases(createEnv(storeDir));

    const firstPath = join(storeDir, 'github_org_repo-a', 'smm.sqlite');
    const secondPath = join(storeDir, 'github_org_repo-b', 'smm.sqlite');
    expect(paths).toEqual([firstPath, secondPath]);
    expect(existsSync(firstPath)).toBe(true);
    expect(existsSync(secondPath)).toBe(true);

    const db = new DatabaseSync(firstPath);
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pipeline_runs'")
        .all();
      const migrations = db
        .prepare('SELECT migration_id FROM smm_schema_migrations WHERE migration_id = ?')
        .all('006_index_pipeline_runs_event');
      expect(tables).toHaveLength(1);
      expect(migrations).toHaveLength(1);
    } finally {
      db.close();
    }
  });

  it('returns an empty list when store data is not configured', () => {
    const storeDir = createStoreDir();

    const paths = migrateConfiguredSqliteDatabases({
      HOME: join(storeDir, 'home'),
      XDG_CONFIG_HOME: join(storeDir, 'config'),
    });

    expect(paths).toEqual([]);
  });

  it('migrates the active legacy configuration when no projects are configured', () => {
    const storeDir = createStoreDir();
    writeFileSync(
      join(storeDir, 'smm_config.json'),
      JSON.stringify({ github_repository: 'org/repo-a', git_provider: 'github' }),
      'utf-8'
    );

    const paths = migrateConfiguredSqliteDatabases(createEnv(storeDir));

    expect(paths).toEqual([join(storeDir, 'github_org_repo-a', 'smm.sqlite')]);
    expect(existsSync(paths[0])).toBe(true);
  });

  it('continues migrating other projects when one database fails', () => {
    const storeDir = createStoreDir();
    writeFileSync(
      join(storeDir, 'smm_config.json'),
      JSON.stringify({
        projects: [{ github_repository: 'org/repo-a' }, { github_repository: 'org/repo-b' }],
      }),
      'utf-8'
    );
    mkdirSync(join(storeDir, 'github_org_repo-a', 'smm.sqlite'), { recursive: true });
    const logger = new MockLoggerBuilder().withLevel('ERROR').build();

    const paths = migrateConfiguredSqliteDatabases(createEnv(storeDir), logger);

    expect(paths).toEqual([join(storeDir, 'github_org_repo-b', 'smm.sqlite')]);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('github_org_repo-a'),
      expect.anything()
    );
  });
});
