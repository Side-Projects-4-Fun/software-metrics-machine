import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openSqliteConnection } from '..';

describe('sqlite connection utility', () => {
  let tempDir: string | undefined;

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  function createTempDir(): string {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-connection-'));
    return tempDir;
  }

  it('creates a connection that can execute queries', () => {
    const dbPath = join(createTempDir(), 'smm.sqlite');
    const db = openSqliteConnection(dbPath);

    try {
      db.exec('CREATE TABLE test (id INTEGER PRIMARY KEY, name TEXT)');
      db.prepare('INSERT INTO test (id, name) VALUES (?, ?)').run(1, 'hello');
      const row = db.prepare('SELECT name FROM test WHERE id = ?').get(1) as {
        name: string;
      };

      expect(row.name).toBe('hello');
    } finally {
      db.close();
    }
  });
});

describe('WAL mode via migrations', () => {
  let tempDir: string | undefined;

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = undefined;
    }
  });

  function createTempDir(): string {
    tempDir = mkdtempSync(join(tmpdir(), 'smm-wal-'));
    return tempDir;
  }

  it('applies migrations and enables WAL journal mode when opening a connection', () => {
    const dbPath = join(createTempDir(), 'smm.sqlite');
    const db = openSqliteConnection(dbPath);

    try {
      const row = db.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
      const table = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pipeline_runs'")
        .get() as { name: string } | undefined;

      expect(row.journal_mode).toBe('wal');
      expect(table?.name).toBe('pipeline_runs');
    } finally {
      db.close();
    }
  });

  it('retains WAL mode on subsequent connections to the same database', () => {
    const dbPath = join(createTempDir(), 'smm.sqlite');

    openSqliteConnection(dbPath).close();

    const secondDb = openSqliteConnection(dbPath);
    try {
      const row = secondDb.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
      expect(row.journal_mode).toBe('wal');
    } finally {
      secondDb.close();
    }
  });
});
