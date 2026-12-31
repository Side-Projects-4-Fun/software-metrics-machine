import { DatabaseSync } from 'node:sqlite';
import { applySqliteMigrations } from './sqlite-migrations';

const BUSY_TIMEOUT_MS = 1000;

export function openSqliteConnection(dbPath: string): DatabaseSync {
  const db = new DatabaseSync(dbPath, { timeout: BUSY_TIMEOUT_MS });
  applySqliteMigrations(db);
  return db;
}
