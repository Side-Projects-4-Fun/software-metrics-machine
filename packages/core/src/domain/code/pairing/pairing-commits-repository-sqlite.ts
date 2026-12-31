import * as fs from 'fs/promises';
import * as path from 'path';
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type { EnvironmentConfiguration } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import { openSqliteConnection } from '../../../infrastructure/sqlite-connection';
import { readSqliteText } from '../../../infrastructure/sqlite-row-values';
import type { Commit } from '../../../domain-types';
import type { PairingCommitQuery, PairingCommitsRepository } from './pairing-commits-repository';

const YIELD_EVERY_ROWS = 500;

type CommitQuery = {
  sql: string;
  params: string[];
};

export class PairingCommitsSqliteRepository implements PairingCommitsRepository {
  private readonly sqliteDbPath: string;
  private readonly commitsNamespace: string;

  constructor(configuration: EnvironmentConfiguration) {
    this.sqliteDbPath = RepositoryFactory.getSqliteDatabasePath(configuration);
    this.commitsNamespace = RepositoryFactory.getSqliteNamespace(
      `${configuration.getGitPath()}/commits.json`,
      configuration
    );
  }

  async *iterateCommits(query: PairingCommitQuery = {}): AsyncGenerator<Commit> {
    await fs.mkdir(path.dirname(this.sqliteDbPath), { recursive: true });
    const db = openSqliteConnection(this.sqliteDbPath);
    try {
      if (!this.tableExists(db, 'commits')) {
        return;
      }

      const { sql, params } = this.buildQuery(query);
      let processedRows = 0;

      for (const row of db.prepare(sql).iterate(...params)) {
        yield this.toCommit(row);
        processedRows += 1;
        if (processedRows % YIELD_EVERY_ROWS === 0) {
          await yieldToEventLoop();
        }
      }
    } finally {
      db.close();
    }
  }

  private tableExists(db: DatabaseSync, tableName: string): boolean {
    return Boolean(
      db
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1")
        .get(tableName)
    );
  }

  private buildQuery(query: PairingCommitQuery): CommitQuery {
    const whereClauses = ['namespace = ?'];
    const params = [this.commitsNamespace];

    if (query.startBoundary) {
      whereClauses.push('(julianday(timestamp) IS NULL OR julianday(timestamp) >= julianday(?))');
      params.push(query.startBoundary);
    }

    if (query.endBoundary) {
      whereClauses.push('(julianday(timestamp) IS NULL OR julianday(timestamp) <= julianday(?))');
      params.push(query.endBoundary);
    }

    const selectedAuthors = query.selectedAuthors || [];
    if (selectedAuthors.length > 0) {
      whereClauses.push(`LOWER(author) IN (${selectedAuthors.map(() => '?').join(', ')})`);
      params.push(...selectedAuthors.map((author) => author.toLowerCase()));
    }

    const excludedAuthors = query.excludedAuthors || [];
    if (excludedAuthors.length > 0) {
      whereClauses.push(`LOWER(author) NOT IN (${excludedAuthors.map(() => '?').join(', ')})`);
      params.push(...excludedAuthors.map((author) => author.toLowerCase()));
    }

    return {
      sql: `SELECT hash, author, msg, subject, timestamp, co_authors_json
            FROM commits
            WHERE ${whereClauses.join(' AND ')}
            ORDER BY position ASC, hash ASC`,
      params,
    };
  }

  private toCommit(row: Record<string, SQLOutputValue>): Commit {
    return {
      hash: readSqliteText(row, 'hash') ?? '',
      author: readSqliteText(row, 'author') ?? '',
      msg: readSqliteText(row, 'msg') ?? '',
      subject: readSqliteText(row, 'subject') ?? undefined,
      timestamp: readSqliteText(row, 'timestamp') ?? '',
      coAuthors: parseCoAuthors(readSqliteText(row, 'co_authors_json')),
    };
  }
}

function parseCoAuthors(value: string | null): string[] | undefined {
  if (!value) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) {
      return undefined;
    }

    return parsed.map((item) => String(item));
  } catch {
    return undefined;
  }
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}
