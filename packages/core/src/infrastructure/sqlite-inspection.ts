import * as fs from 'fs';
import { join } from 'path';
import { DatabaseSync } from 'node:sqlite';

export type SqliteNamespaceStats = {
  namespace: string;
  rows: number;
  payloadBytes: number;
};

export type SqliteTableStats = {
  name: string;
  rows: number;
  payloadBytes: number;
  namespaces: SqliteNamespaceStats[];
};

export type SqliteDatabaseStats = {
  database: string;
  fileSizeBytes: number;
  tables: SqliteTableStats[];
};

export function resolveSqliteDatabasePaths(targetPath?: string, storeDataAt?: string): string[] {
  const candidate = targetPath || storeDataAt;
  if (!candidate) {
    throw new Error('Set SMM_STORE_DATA_AT or pass a data directory to inspect.');
  }

  if (!fs.existsSync(candidate)) {
    throw new Error(`No smm.sqlite database found at ${resolveCandidateDatabasePath(candidate)}`);
  }

  if (!fs.statSync(candidate).isDirectory()) {
    return [candidate];
  }

  const directDatabase = join(candidate, 'smm.sqlite');
  if (fs.existsSync(directDatabase)) {
    return [directDatabase];
  }

  const projectDatabases = fs
    .readdirSync(candidate, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(candidate, entry.name, 'smm.sqlite'))
    .filter((databasePath) => fs.existsSync(databasePath))
    .sort();

  if (projectDatabases.length === 0) {
    throw new Error(`No smm.sqlite database found under ${candidate}`);
  }

  return projectDatabases;
}

export function collectSqliteStats(
  targetPath?: string,
  storeDataAt?: string
): SqliteDatabaseStats[] {
  return resolveSqliteDatabasePaths(targetPath, storeDataAt).map(collectSqliteDatabaseStats);
}

export function collectSqliteDatabaseStats(databasePath: string): SqliteDatabaseStats {
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const tables = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all() as Array<{ name: string }>;

    const tableStats = tables
      .map((table) => collectTableStats(database, table.name))
      .filter((table) => table.rows > 0 || table.payloadBytes > 0)
      .sort((a, b) => b.payloadBytes - a.payloadBytes || b.rows - a.rows);

    return {
      database: databasePath,
      fileSizeBytes: fs.statSync(databasePath).size,
      tables: tableStats,
    };
  } finally {
    database.close();
  }
}

function resolveCandidateDatabasePath(candidate: string): string {
  return candidate.endsWith('.sqlite') ? candidate : join(candidate, 'smm.sqlite');
}

function collectTableStats(database: DatabaseSync, tableName: string): SqliteTableStats {
  const quotedTable = quoteIdentifier(tableName);
  const columns = (
    database.prepare(`PRAGMA table_info(${quotedTable})`).all() as Array<{ name: string }>
  ).map((column) => column.name);
  const countRow = database.prepare(`SELECT COUNT(*) AS count FROM ${quotedTable}`).get() as {
    count: number;
  };
  const rows = Number(countRow.count);
  const hasPayload = columns.includes('payload');
  const payloadBytes = hasPayload
    ? Number(
        (
          database
            .prepare(`SELECT COALESCE(SUM(LENGTH(payload)), 0) AS bytes FROM ${quotedTable}`)
            .get() as { bytes: number }
        ).bytes
      )
    : 0;
  const namespaces =
    hasPayload && columns.includes('namespace')
      ? (
          database
            .prepare(
              `SELECT namespace, COUNT(*) AS rows, COALESCE(SUM(LENGTH(payload)), 0) AS payloadBytes
               FROM ${quotedTable}
               GROUP BY namespace
               ORDER BY payloadBytes DESC, rows DESC`
            )
            .all() as Array<{ namespace: string; rows: number; payloadBytes: number }>
        ).map((row) => ({
          namespace: row.namespace,
          rows: Number(row.rows),
          payloadBytes: Number(row.payloadBytes),
        }))
      : [];

  return { name: tableName, rows, payloadBytes, namespaces };
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}
