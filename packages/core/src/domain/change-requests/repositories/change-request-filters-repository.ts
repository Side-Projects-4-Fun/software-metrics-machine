import * as fs from 'fs/promises';
import * as path from 'path';
import type { DatabaseSync } from 'node:sqlite';
import type { Logger } from '@smmachine/utils';
import type { EnvironmentConfiguration, Repository } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import { openSqliteConnection } from '../../../infrastructure/sqlite-connection';
import { readSqliteText } from '../../../infrastructure/sqlite-row-values';

export type ChangeRequestFilterOptions = {
  authors: string[];
  labels: string[];
};

export type ChangeRequestFilterOptionsResult = ChangeRequestFilterOptions & {
  commenters: string[];
};

export class ChangeRequestFiltersRepository {
  private readonly sqliteDbPath: string;
  private readonly changeRequestsNamespace: string;
  private readonly changeRequestCommentsNamespace: string;
  private readonly changeRequestFilterOptionsRepository: Repository<ChangeRequestFilterOptions>;

  constructor(configuration: EnvironmentConfiguration, logger: Logger) {
    this.sqliteDbPath = RepositoryFactory.getSqliteDatabasePath(configuration);
    this.changeRequestsNamespace = RepositoryFactory.getSqliteNamespace(
      `${configuration.getPathFromGitProvider()}/prs.json`,
      configuration
    );
    this.changeRequestCommentsNamespace = RepositoryFactory.getSqliteNamespace(
      `${configuration.getPathFromGitProvider()}/pr-comments.json`,
      configuration
    );
    this.changeRequestFilterOptionsRepository =
      RepositoryFactory.create<ChangeRequestFilterOptions>(
        `${configuration.getPathFromGitProvider()}/pull-request-filter-options.json`,
        logger,
        configuration
      );
  }

  async loadOptions(): Promise<ChangeRequestFilterOptionsResult> {
    const cachedOptions =
      (await this.changeRequestFilterOptionsRepository.load()) || (await this.refreshOptions());
    return {
      ...cachedOptions,
      commenters: await this.loadCommenterOptions(),
    };
  }

  async refreshOptions(): Promise<ChangeRequestFilterOptions> {
    const options = await this.withDatabase((db) => ({
      authors: this.loadDistinctValues(
        db,
        'change_requests',
        this.changeRequestsNamespace,
        'author_login'
      ),
      labels: this.loadLabelValues(db),
    }));

    await this.changeRequestFilterOptionsRepository.save(options);
    return options;
  }

  private async loadCommenterOptions(): Promise<string[]> {
    return this.withDatabase((db) =>
      this.loadDistinctValues(
        db,
        'change_request_comments',
        this.changeRequestCommentsNamespace,
        'author_login'
      )
    );
  }

  private async withDatabase<Result>(handler: (db: DatabaseSync) => Result): Promise<Result> {
    await fs.mkdir(path.dirname(this.sqliteDbPath), { recursive: true });
    const db = openSqliteConnection(this.sqliteDbPath);
    try {
      return handler(db);
    } finally {
      db.close();
    }
  }

  private loadDistinctValues(
    db: DatabaseSync,
    tableName: string,
    namespace: string,
    columnName: string
  ): string[] {
    if (!this.tableExists(db, tableName)) {
      return [];
    }

    const rows = db
      .prepare(
        `SELECT DISTINCT ${columnName} AS value
         FROM ${tableName}
         WHERE namespace = ? AND ${columnName} IS NOT NULL`
      )
      .all(namespace);

    return this.normalizeSortedValues(rows.map((row) => readSqliteText(row, 'value')));
  }

  private loadLabelValues(db: DatabaseSync): string[] {
    if (!this.tableExists(db, 'change_requests')) {
      return [];
    }

    const rows = db
      .prepare(
        `SELECT DISTINCT json_extract(label.value, '$.name') AS value
         FROM change_requests
         JOIN json_each(
           CASE
             WHEN json_valid(change_requests.payload)
               THEN json_extract(change_requests.payload, '$.labels')
           END
         ) AS label
         WHERE change_requests.namespace = ?
           AND json_type(label.value) = 'object'
           AND json_extract(label.value, '$.name') IS NOT NULL`
      )
      .all(this.changeRequestsNamespace);

    return this.normalizeSortedValues(rows.map((row) => readSqliteText(row, 'value')));
  }

  private normalizeSortedValues(values: Array<string | null>): string[] {
    const normalized = new Set<string>();
    for (const value of values) {
      const trimmed = (value || '').trim();
      if (trimmed) {
        normalized.add(trimmed);
      }
    }

    return Array.from(normalized).sort((a, b) => a.localeCompare(b));
  }

  private tableExists(db: DatabaseSync, tableName: string): boolean {
    return Boolean(
      db
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1")
        .get(tableName)
    );
  }
}
