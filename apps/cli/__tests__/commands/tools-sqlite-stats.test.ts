import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from 'commander';
import { SqliteRepository } from '@smmachine/core';
import { Logger } from '@smmachine/utils';
import { commands } from '../../src';

type TestRecord = {
  id: number;
  name: string;
};

describe('cli: Tools Commands - sqlite-stats', () => {
  let program: Command;
  let consoleSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;
  let tempDir: string | undefined;
  const logger = new Logger('SqliteStatsCliTest', 'CRITICAL');

  const getOutput = () =>
    consoleSpy.mock.calls
      .flat()
      .filter((value: unknown): value is string => typeof value === 'string')
      .join('\n');

  beforeEach(() => {
    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    exitSpy = vi.spyOn(process, 'exit').mockImplementation((code?: number) => {
      throw new Error(`process.exit(${code ?? 0})`);
    });
    program = commands();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    exitSpy.mockRestore();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  async function createProjectDatabase(): Promise<{ storeRoot: string; dbPath: string }> {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-cli-sqlite-stats-'));
    const dbPath = join(tempDir, 'github_acme_widgets', 'smm.sqlite');
    await new SqliteRepository<TestRecord>(dbPath, 'records.json', logger).saveAll([
      { id: 1, name: 'first' },
    ]);

    return { storeRoot: tempDir, dbPath };
  }

  it('reports table sizes for the active project database by default', async () => {
    const { storeRoot, dbPath } = await createProjectDatabase();
    vi.stubEnv('SMM_STORE_DATA_AT', storeRoot);

    await program.parseAsync(['--project', 'acme/widgets', 'tools', 'sqlite-stats'], {
      from: 'user',
    });

    const output = getOutput();

    expect(output).toContain(`Database: ${dbPath}`);
    expect(output).toContain('repository_records');
    expect(output).toContain('Payload');
  });

  it('scans every project database when --path points at the store root', async () => {
    const { storeRoot, dbPath } = await createProjectDatabase();
    const secondDbPath = join(storeRoot, 'github_other_repo', 'smm.sqlite');
    await new SqliteRepository<TestRecord>(secondDbPath, 'records.json', logger).saveAll([
      { id: 2, name: 'second' },
    ]);
    vi.stubEnv('SMM_STORE_DATA_AT', storeRoot);

    await program.parseAsync(
      ['--project', 'acme/widgets', 'tools', 'sqlite-stats', '--path', storeRoot],
      { from: 'user' }
    );

    const output = getOutput();

    expect(output).toContain(dbPath);
    expect(output).toContain(secondDbPath);
  });

  it('prints JSON when --output json is provided', async () => {
    const { storeRoot, dbPath } = await createProjectDatabase();
    vi.stubEnv('SMM_STORE_DATA_AT', storeRoot);

    await program.parseAsync(
      ['--project', 'acme/widgets', 'tools', 'sqlite-stats', '--output', 'json'],
      { from: 'user' }
    );

    const report = JSON.parse(getOutput()) as {
      database: string;
      fileSizeBytes: number;
      tables: Array<{ name: string }>;
    };

    expect(report.database).toBe(dbPath);
    expect(report.fileSizeBytes).toBeGreaterThan(0);
    expect(report.tables.length).toBeGreaterThan(0);
  });

  it('exits with an error when the database cannot be found', async () => {
    const { storeRoot } = await createProjectDatabase();
    vi.stubEnv('SMM_STORE_DATA_AT', storeRoot);

    await expect(
      program.parseAsync(
        [
          '--project',
          'acme/widgets',
          'tools',
          'sqlite-stats',
          '--path',
          join(storeRoot, 'missing'),
        ],
        { from: 'user' }
      )
    ).rejects.toThrow('process.exit(1)');

    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(getOutput()).toContain('No smm.sqlite database found at');
  });
});
