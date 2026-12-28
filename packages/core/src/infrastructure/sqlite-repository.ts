import * as fs from 'fs/promises';
import * as path from 'path';
import type { DatabaseSync } from 'node:sqlite';
import type { Logger } from '@smmachine/utils';
import type { Repository } from './repository';
import { applySqliteMigrations } from './sqlite-migrations';
import { openSqliteConnection } from './sqlite-connection';
import { buildSqliteLoadStats, logSqliteLoadStats } from './sqlite-load-stats';

type PayloadRow = {
  payload: string;
};

type RecordLike = Record<string, unknown>;

export class SqliteRepository<Item> implements Repository<Item> {
  constructor(
    private readonly dbPath: string,
    private readonly namespace: string,
    private readonly logger: Logger
  ) {}

  serialize(item: Item): string {
    return JSON.stringify(item);
  }

  deserialize(data: string): Item {
    return JSON.parse(data) as Item;
  }

  async initialize(): Promise<void> {
    await this.ensureDirectoryExists();
    const db = this.openDatabase();
    try {
      this.ensureSchema(db);
    } finally {
      db.close();
    }
  }

  async save(item: Item): Promise<void> {
    await this.ensureDirectoryExists();
    const db = this.openDatabase();
    try {
      this.ensureSchema(db);
      if (this.isAnySonarqubeNamespace()) {
        this.saveSonarqubeEntries(db, item, this.getSonarqubeTableName());
      } else {
        db.prepare(
          `INSERT OR REPLACE INTO repository_records
            (namespace, record_key, payload, position, updated_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(this.namespace, '__singleton__', this.serialize(item), 0, new Date().toISOString());
      }
    } finally {
      db.close();
    }
  }

  async saveAll(items: Item[]): Promise<void> {
    await this.ensureDirectoryExists();
    const db = this.openDatabase();
    try {
      this.ensureSchema(db);
      db.exec('BEGIN IMMEDIATE TRANSACTION');
      try {
        if (this.isPipelineRunsNamespace()) {
          this.savePipelineRuns(db, items);
        } else if (this.isPipelineJobsNamespace()) {
          this.savePipelineJobs(db, items);
        } else if (this.isCommitsNamespace()) {
          this.saveCommits(db, items);
        } else if (this.isChangeRequestsNamespace()) {
          this.saveChangeRequests(db, items);
        } else if (this.isChangeRequestCommentsNamespace()) {
          this.saveChangeRequestComments(db, items);
        } else {
          this.saveGenericRecords(db, items);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } finally {
      db.close();
    }
  }

  async load(): Promise<Item | null> {
    await this.ensureDirectoryExists();
    const db = this.openDatabase();
    try {
      this.ensureSchema(db);
      if (this.isAnySonarqubeNamespace()) {
        return this.loadSonarqubeEntries(db, this.getSonarqubeTableName());
      }
      const row = db
        .prepare(
          `SELECT payload
           FROM repository_records
           WHERE namespace = ?
           ORDER BY CASE WHEN record_key = '__singleton__' THEN 0 ELSE 1 END, position ASC
           LIMIT 1`
        )
        .get(this.namespace) as PayloadRow | undefined;

      return row ? this.deserialize(row.payload) : null;
    } finally {
      db.close();
    }
  }

  async loadAll(): Promise<Item[]> {
    await this.ensureDirectoryExists();
    const db = this.openDatabase();
    try {
      this.ensureSchema(db);
      const startedAtMs = Date.now();
      const heapUsedBeforeBytes = process.memoryUsage().heapUsed;

      const rows = this.loadRows(db);
      const items = rows.map((row) => this.deserialize(row.payload));
      logSqliteLoadStats(
        this.logger,
        buildSqliteLoadStats({
          namespace: this.namespace,
          rows,
          startedAtMs,
          heapUsedBeforeBytes,
        })
      );

      return items;
    } finally {
      db.close();
    }
  }

  async delete(): Promise<void> {
    await this.ensureDirectoryExists();
    const db = this.openDatabase();
    try {
      this.ensureSchema(db);
      if (this.isPipelineRunsNamespace()) {
        db.prepare('DELETE FROM pipeline_runs WHERE namespace = ?').run(this.namespace);
      } else if (this.isPipelineJobsNamespace()) {
        db.prepare('DELETE FROM pipeline_jobs WHERE namespace = ?').run(this.namespace);
      } else if (this.isCommitsNamespace()) {
        db.prepare('DELETE FROM commits WHERE namespace = ?').run(this.namespace);
        db.prepare('DELETE FROM repository_records WHERE namespace = ?').run(this.namespace);
      } else if (this.isChangeRequestsNamespace()) {
        db.prepare('DELETE FROM change_requests WHERE namespace = ?').run(this.namespace);
      } else if (this.isChangeRequestCommentsNamespace()) {
        db.prepare('DELETE FROM change_request_comments WHERE namespace = ?').run(this.namespace);
      } else if (this.isAnySonarqubeNamespace()) {
        db.prepare(`DELETE FROM ${this.getSonarqubeTableName()} WHERE namespace = ?`).run(
          this.namespace
        );
      } else {
        db.prepare('DELETE FROM repository_records WHERE namespace = ?').run(this.namespace);
      }
    } finally {
      db.close();
    }
  }

  async exists(): Promise<boolean> {
    await this.ensureDirectoryExists();
    const db = this.openDatabase();
    try {
      this.ensureSchema(db);
      const tableName = this.getTableName();
      const row = db
        .prepare(`SELECT 1 FROM ${tableName} WHERE namespace = ? LIMIT 1`)
        .get(this.namespace);
      if (!row && this.isCommitsNamespace()) {
        return Boolean(
          db
            .prepare('SELECT 1 FROM repository_records WHERE namespace = ? LIMIT 1')
            .get(this.namespace)
        );
      }
      return Boolean(row);
    } finally {
      db.close();
    }
  }

  private openDatabase(): DatabaseSync {
    return openSqliteConnection(this.dbPath);
  }

  private ensureSchema(db: DatabaseSync): void {
    applySqliteMigrations(db);
  }

  private saveGenericRecords(db: DatabaseSync, items: Item[]): void {
    db.prepare('DELETE FROM repository_records WHERE namespace = ?').run(this.namespace);
    const insert = db.prepare(
      `INSERT INTO repository_records
        (namespace, record_key, payload, position, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    const updatedAt = new Date().toISOString();

    items.forEach((item, index) => {
      insert.run(
        this.namespace,
        this.getRecordKey(item, index),
        this.serialize(item),
        index,
        updatedAt
      );
    });
  }

  private savePipelineRuns(db: DatabaseSync, items: Item[]): void {
    db.prepare('DELETE FROM pipeline_runs WHERE namespace = ?').run(this.namespace);
    const insert = db.prepare(
      `INSERT INTO pipeline_runs
        (
          namespace, id, run_number, name, path, event, status, conclusion,
          head_branch, created_at, updated_at, run_started_at, run_attempt,
          payload, position, stored_at
        )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const storedAt = new Date().toISOString();

    items.forEach((item, index) => {
      const run = this.asRecord(item);
      insert.run(
        this.namespace,
        this.getRequiredRecordId(run, index),
        this.toNullableNumber(run.run_number),
        this.toNullableString(run.name),
        this.toNullableString(run.path),
        this.toNullableString(run.event),
        this.toNullableString(run.status),
        this.toNullableString(run.conclusion),
        this.toNullableString(run.head_branch),
        this.toNullableString(run.created_at),
        this.toNullableString(run.updated_at),
        this.toNullableString(run.run_started_at),
        this.toNullableNumber(run.run_attempt),
        this.serialize(item),
        index,
        storedAt
      );
    });
  }

  private savePipelineJobs(db: DatabaseSync, items: Item[]): void {
    db.prepare('DELETE FROM pipeline_jobs WHERE namespace = ?').run(this.namespace);
    const insert = db.prepare(
      `INSERT INTO pipeline_jobs
        (
          namespace, id, run_id, name, status, conclusion, started_at,
          completed_at, payload, position, stored_at
        )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const storedAt = new Date().toISOString();

    items.forEach((item, index) => {
      const job = this.asRecord(item);
      insert.run(
        this.namespace,
        this.getRequiredRecordId(job, index),
        this.toRequiredString(job.run_id, ''),
        this.toNullableString(job.name),
        this.toNullableString(job.status),
        this.toNullableString(job.conclusion),
        this.toNullableString(job.started_at),
        this.toNullableString(job.completed_at),
        this.serialize(item),
        index,
        storedAt
      );
    });
  }

  private saveCommits(db: DatabaseSync, items: Item[]): void {
    db.prepare('DELETE FROM commits WHERE namespace = ?').run(this.namespace);
    db.prepare('DELETE FROM repository_records WHERE namespace = ?').run(this.namespace);
    const insert = db.prepare(
      `INSERT INTO commits
        (
          namespace, hash, author, email, msg, subject, timestamp,
          co_authors_json, files_json, payload, position, stored_at
        )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const storedAt = new Date().toISOString();

    items.forEach((item, index) => {
      const commit = this.asRecord(item);
      insert.run(
        this.namespace,
        this.toRequiredString(commit.hash, String(index)),
        this.toNullableString(commit.author),
        this.toNullableString(commit.email),
        this.toNullableString(commit.msg),
        this.toNullableString(commit.subject),
        this.toNullableTimestamp(commit.timestamp),
        this.toNullableJsonString(commit.coAuthors),
        this.toNullableJsonString(commit.files),
        this.serialize(item),
        index,
        storedAt
      );
    });
  }

  private saveChangeRequests(db: DatabaseSync, items: Item[]): void {
    db.prepare('DELETE FROM change_requests WHERE namespace = ?').run(this.namespace);
    const insert = db.prepare(
      `INSERT INTO change_requests
        (
          namespace, id, number, state, title, author_login, author_id,
          created_at, updated_at, closed_at, merged_at, html_url,
          payload, position, stored_at
        )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const storedAt = new Date().toISOString();

    items.forEach((item, index) => {
      const pr = this.asRecord(item);
      const user = this.asNestedRecord(pr.user);
      insert.run(
        this.namespace,
        this.getRequiredRecordId(pr, index),
        this.toNullableNumber(pr.number),
        this.toNullableString(pr.state),
        this.toNullableString(pr.title),
        this.toNullableString(user.login),
        this.toNullableString(user.id),
        this.toNullableString(pr.created_at),
        this.toNullableString(pr.updated_at),
        this.toNullableString(pr.closed_at),
        this.toNullableString(pr.merged_at),
        this.toNullableString(pr.html_url),
        this.serialize(item),
        index,
        storedAt
      );
    });
  }

  private saveChangeRequestComments(db: DatabaseSync, items: Item[]): void {
    db.prepare('DELETE FROM change_request_comments WHERE namespace = ?').run(this.namespace);
    const insert = db.prepare(
      `INSERT INTO change_request_comments
        (
          namespace, id, change_request_number, change_request_url, author_login,
          author_id, path, created_at, updated_at, html_url,
          payload, position, stored_at
        )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const storedAt = new Date().toISOString();

    items.forEach((item, index) => {
      const comment = this.asRecord(item);
      const user = this.asNestedRecord(comment.user);
      insert.run(
        this.namespace,
        this.getRequiredRecordId(comment, index),
        this.extractChangeRequestNumber(comment.pull_request_url),
        this.toNullableString(comment.pull_request_url),
        this.toNullableString(user.login),
        this.toNullableString(user.id),
        this.toNullableString(comment.path),
        this.toNullableString(comment.created_at),
        this.toNullableString(comment.updated_at),
        this.toNullableString(comment.html_url),
        this.serialize(item),
        index,
        storedAt
      );
    });
  }

  private saveSonarqubeEntries(db: DatabaseSync, item: Item, tableName: string): void {
    db.prepare(`DELETE FROM ${tableName} WHERE namespace = ?`).run(this.namespace);
    const store = this.asRecord(item);
    const entries = store.entries as Array<Record<string, unknown>> | undefined;
    if (!entries || entries.length === 0) {
      return;
    }

    const insert = db.prepare(
      `INSERT INTO ${tableName}
        (namespace, entry_index, fetched_at, payload, stored_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    const storedAt = new Date().toISOString();

    entries.forEach((entry, index) => {
      insert.run(
        this.namespace,
        index,
        this.toNullableString(entry.fetchedAt) ?? '',
        this.serialize(entry as unknown as Item),
        storedAt
      );
    });
  }

  private loadSonarqubeEntries(db: DatabaseSync, tableName: string): Item | null {
    const startedAtMs = Date.now();
    const heapUsedBeforeBytes = process.memoryUsage().heapUsed;
    const rows = db
      .prepare(
        `SELECT payload
         FROM ${tableName}
         WHERE namespace = ?
         ORDER BY entry_index ASC`
      )
      .all(this.namespace) as { payload: string }[];

    const entries = rows.length === 0 ? [] : rows.map((row) => this.deserialize(row.payload));
    logSqliteLoadStats(
      this.logger,
      buildSqliteLoadStats({
        namespace: this.namespace,
        rows,
        startedAtMs,
        heapUsedBeforeBytes,
      })
    );

    if (rows.length === 0) {
      return null;
    }

    return { entries } as unknown as Item;
  }

  private loadRows(db: DatabaseSync): PayloadRow[] {
    if (this.isPipelineRunsNamespace()) {
      return db
        .prepare(
          `SELECT payload
           FROM pipeline_runs
           WHERE namespace = ?
           ORDER BY position ASC, id ASC`
        )
        .all(this.namespace) as PayloadRow[];
    }

    if (this.isPipelineJobsNamespace()) {
      return db
        .prepare(
          `SELECT payload
           FROM pipeline_jobs
           WHERE namespace = ?
           ORDER BY position ASC, id ASC`
        )
        .all(this.namespace) as PayloadRow[];
    }

    if (this.isCommitsNamespace()) {
      const rows = db
        .prepare(
          `SELECT payload
           FROM commits
           WHERE namespace = ?
           ORDER BY position ASC, hash ASC`
        )
        .all(this.namespace) as PayloadRow[];

      if (rows.length > 0) {
        return rows;
      }
    }

    if (this.isChangeRequestsNamespace()) {
      return db
        .prepare(
          `SELECT payload
           FROM change_requests
           WHERE namespace = ?
           ORDER BY position ASC, id ASC`
        )
        .all(this.namespace) as PayloadRow[];
    }

    if (this.isChangeRequestCommentsNamespace()) {
      return db
        .prepare(
          `SELECT payload
           FROM change_request_comments
           WHERE namespace = ?
           ORDER BY position ASC, id ASC`
        )
        .all(this.namespace) as PayloadRow[];
    }

    if (this.isAnySonarqubeNamespace()) {
      const tableName = this.getSonarqubeTableName();
      return db
        .prepare(
          `SELECT payload
           FROM ${tableName}
           WHERE namespace = ?
           ORDER BY entry_index ASC`
        )
        .all(this.namespace) as PayloadRow[];
    }

    return db
      .prepare(
        `SELECT payload
         FROM repository_records
         WHERE namespace = ?
         ORDER BY position ASC, record_key ASC`
      )
      .all(this.namespace) as PayloadRow[];
  }

  private getTableName(): string {
    if (this.isPipelineRunsNamespace()) {
      return 'pipeline_runs';
    }
    if (this.isPipelineJobsNamespace()) {
      return 'pipeline_jobs';
    }
    if (this.isCommitsNamespace()) {
      return 'commits';
    }
    if (this.isChangeRequestsNamespace()) {
      return 'change_requests';
    }
    if (this.isChangeRequestCommentsNamespace()) {
      return 'change_request_comments';
    }
    if (this.isAnySonarqubeNamespace()) {
      return this.getSonarqubeTableName();
    }
    return 'repository_records';
  }

  private isPipelineRunsNamespace(): boolean {
    return path.basename(this.namespace) === 'pipeline-runs';
  }

  private isPipelineJobsNamespace(): boolean {
    return path.basename(this.namespace) === 'pipeline-jobs';
  }

  private isCommitsNamespace(): boolean {
    return path.basename(this.namespace) === 'commits.json';
  }

  private isChangeRequestsNamespace(): boolean {
    return path.basename(this.namespace) === 'prs.json';
  }

  private isChangeRequestCommentsNamespace(): boolean {
    return path.basename(this.namespace) === 'pr-comments.json';
  }

  private isSonarqubeMeasuresNamespace(): boolean {
    return path.basename(this.namespace) === 'measures.json';
  }

  private isSonarqubeComponentTreeNamespace(): boolean {
    return path.basename(this.namespace) === 'component-tree.json';
  }

  private isSonarqubeHistoricalMeasuresNamespace(): boolean {
    return path.basename(this.namespace) === 'historical-measures.json';
  }

  private isAnySonarqubeNamespace(): boolean {
    return (
      this.isSonarqubeMeasuresNamespace() ||
      this.isSonarqubeComponentTreeNamespace() ||
      this.isSonarqubeHistoricalMeasuresNamespace()
    );
  }

  private getSonarqubeTableName(): string {
    if (this.isSonarqubeMeasuresNamespace()) return 'sonarqube_measures';
    if (this.isSonarqubeComponentTreeNamespace()) return 'sonarqube_component_tree';
    return 'sonarqube_historical_measures';
  }

  private getRecordKey(item: Item, index: number): string {
    return this.getRequiredRecordId(this.asRecord(item), index);
  }

  private getRequiredRecordId(record: RecordLike, fallback: number): string {
    return this.toRequiredString(record.id, String(fallback));
  }

  private asRecord(item: Item): RecordLike {
    return item && typeof item === 'object' ? (item as RecordLike) : {};
  }

  private asNestedRecord(item: unknown): RecordLike {
    return item && typeof item === 'object' ? (item as RecordLike) : {};
  }

  private extractChangeRequestNumber(value: unknown): number | null {
    const text = this.toNullableString(value);
    if (!text) {
      return null;
    }

    const match = text.match(/\/(?:pulls|merge_requests)\/(\d+)(?:$|[/?#])/);
    return match ? this.toNullableNumber(match[1]) : null;
  }

  private toNullableString(value: unknown): string | null {
    if (value === undefined || value === null) {
      return null;
    }
    return String(value);
  }

  private toRequiredString(value: unknown, fallback: string): string {
    const normalized = this.toNullableString(value);
    return normalized && normalized.length > 0 ? normalized : fallback;
  }

  private toNullableTimestamp(value: unknown): string | null {
    if (value instanceof Date) {
      return value.toISOString();
    }

    return this.toNullableString(value);
  }

  private toNullableJsonString(value: unknown): string | null {
    if (value === undefined || value === null) {
      return null;
    }

    return JSON.stringify(value);
  }

  private toNullableNumber(value: unknown): number | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private async ensureDirectoryExists(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
    }
  }
}
