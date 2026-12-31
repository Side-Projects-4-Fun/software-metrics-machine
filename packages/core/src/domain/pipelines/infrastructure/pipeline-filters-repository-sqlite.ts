import * as fs from 'fs/promises';
import * as path from 'path';
import type { DatabaseSync } from 'node:sqlite';
import type { EnvironmentConfiguration, Repository } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import { openSqliteConnection } from '../../../infrastructure/sqlite-connection';
import { readSqliteText } from '../../../infrastructure/sqlite-row-values';
import type {
  PipelineFilterOptions,
  PipelineFilterOptionsQuery,
  PipelineFiltersRepository,
} from '../repositories/pipeline-filters-repository';

type PipelineRunValueColumn = 'status' | 'conclusion' | 'head_branch' | 'event';

export class PipelineFiltersSqliteRepository implements PipelineFiltersRepository {
  private readonly sqliteDbPath: string;
  private readonly pipelineRunsNamespace: string;
  private readonly pipelineJobsNamespace: string;

  constructor(
    configuration: EnvironmentConfiguration,
    private readonly pipelineFilterOptionsRepository: Repository<PipelineFilterOptions>
  ) {
    this.sqliteDbPath = RepositoryFactory.getSqliteDatabasePath(configuration);
    this.pipelineRunsNamespace = RepositoryFactory.getPipelineRunsSqliteNamespace(configuration);
    this.pipelineJobsNamespace = RepositoryFactory.getPipelineJobsSqliteNamespace(configuration);
  }

  async loadOptions(query: PipelineFilterOptionsQuery = {}): Promise<PipelineFilterOptions> {
    const cachedOptions = await this.pipelineFilterOptionsRepository.load();
    const options = cachedOptions || (await this.refreshOptions());

    if (!query?.workflowPath) {
      return options;
    }

    return {
      ...options,
      jobs: options.jobsByWorkflowPath?.[query.workflowPath] || [],
    };
  }

  async refreshOptions(): Promise<PipelineFilterOptions> {
    const options = await this.loadOptionsFromDatabase();
    await this.pipelineFilterOptionsRepository.save(options);
    return options;
  }

  private async loadOptionsFromDatabase(): Promise<PipelineFilterOptions> {
    await fs.mkdir(path.dirname(this.sqliteDbPath), { recursive: true });
    const db = openSqliteConnection(this.sqliteDbPath);
    try {
      if (!this.tableExists(db, 'pipeline_runs') || !this.tableExists(db, 'pipeline_jobs')) {
        return this.emptyOptions();
      }

      return {
        workflows: this.loadWorkflows(db),
        statuses: this.loadDistinctValues(db, 'status'),
        conclusions: this.loadDistinctValues(db, 'conclusion'),
        branches: this.loadDistinctValues(db, 'head_branch'),
        events: this.loadDistinctValues(db, 'event'),
        jobs: this.loadJobNames(db).map((name) => ({ name, id: name })),
        jobsByWorkflowPath: this.loadJobsByWorkflowPath(db),
      };
    } finally {
      db.close();
    }
  }

  private loadWorkflows(db: DatabaseSync): Array<{ name: string; path: string }> {
    const rows = db
      .prepare(
        `SELECT workflowPath, workflowName
         FROM (
           SELECT TRIM(path) AS workflowPath,
                  COALESCE(NULLIF(TRIM(name), ''), TRIM(path)) AS workflowName,
                  ROW_NUMBER() OVER (
                    PARTITION BY TRIM(path)
                    ORDER BY position DESC, id DESC
                  ) AS rowNumber
           FROM pipeline_runs
           WHERE namespace = ? AND path IS NOT NULL AND TRIM(path) <> ''
         )
         WHERE rowNumber = 1
         ORDER BY workflowPath ASC`
      )
      .all(this.pipelineRunsNamespace);

    return rows
      .map((row) => {
        const workflowPath = (readSqliteText(row, 'workflowPath') || '').trim();
        const workflowName = (readSqliteText(row, 'workflowName') || '').trim() || workflowPath;
        return { name: workflowName, path: workflowPath };
      })
      .filter((workflow) => workflow.path.length > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private loadDistinctValues(db: DatabaseSync, column: PipelineRunValueColumn): string[] {
    const rows = db
      .prepare(
        `SELECT DISTINCT ${column} AS value
         FROM pipeline_runs
         WHERE namespace = ? AND ${column} IS NOT NULL`
      )
      .all(this.pipelineRunsNamespace);

    return this.normalizeSortedValues(rows.map((row) => readSqliteText(row, 'value')));
  }

  private loadJobNames(db: DatabaseSync): string[] {
    const rows = db
      .prepare(
        `SELECT DISTINCT j.name AS value
         FROM pipeline_jobs j
         JOIN pipeline_runs r
           ON r.id = j.run_id
          AND r.namespace = ?
         WHERE j.namespace = ?
           AND j.name IS NOT NULL`
      )
      .all(this.pipelineRunsNamespace, this.pipelineJobsNamespace);

    return this.normalizeSortedValues(rows.map((row) => readSqliteText(row, 'value')));
  }

  private loadJobsByWorkflowPath(
    db: DatabaseSync
  ): Record<string, Array<{ name: string; id: string }>> {
    const rows = db
      .prepare(
        `SELECT DISTINCT r.path AS workflowPath, j.name AS jobName
         FROM pipeline_jobs j
         JOIN pipeline_runs r
           ON r.id = j.run_id
          AND r.namespace = ?
         WHERE j.namespace = ?
           AND r.path IS NOT NULL
           AND j.name IS NOT NULL
         ORDER BY r.path ASC, j.name ASC`
      )
      .all(this.pipelineRunsNamespace, this.pipelineJobsNamespace);

    const jobNamesByWorkflowPath = new Map<string, Set<string>>();
    for (const row of rows) {
      const workflowPath = (readSqliteText(row, 'workflowPath') || '').trim();
      const jobName = (readSqliteText(row, 'jobName') || '').trim();
      if (!workflowPath || !jobName) {
        continue;
      }

      const names = jobNamesByWorkflowPath.get(workflowPath) || new Set<string>();
      names.add(jobName);
      jobNamesByWorkflowPath.set(workflowPath, names);
    }

    return Object.fromEntries(
      Array.from(jobNamesByWorkflowPath.entries()).map(([workflowPath, names]) => [
        workflowPath,
        this.normalizeSortedValues(Array.from(names)).map((name) => ({ name, id: name })),
      ])
    );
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

  private emptyOptions(): PipelineFilterOptions {
    return {
      workflows: [],
      statuses: [],
      conclusions: [],
      branches: [],
      events: [],
      jobs: [],
      jobsByWorkflowPath: {},
    };
  }
}
