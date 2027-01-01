import * as fs from 'fs';
import type { Logger } from '@smmachine/utils';
import type {
  CodeChurn,
  CodeChurnResult,
  CodeMaatCodeChurnEntry,
  CodeMaatEntityChurnEntry,
  CodeMaatEntityEffortEntry,
  CodeMaatEntityOwnershipEntry,
  CodeMaatFileCouplingEntry,
  CodeMaatLayeredCouplingEntry,
  CodemaatAnalysisResult,
  LayeredCoupling,
  FileCoupling,
} from '../../../../providers/codemaat/types';
import type { EnvironmentConfiguration } from '../../../../infrastructure/configuration';
import path from 'path';
import { matchesPathPattern, normalizePatternList } from '../../../../domain/code/pattern-filters';
import { detectCsvDelimiter, parseCsvRecords, parseCsvRows } from '../../../../infrastructure/csv';
import type {
  AuthorChurnRecord,
  CodeMaatChurnOptions,
  CodeMaatEntityFilterOptions,
  EntityChurnRecord,
  EntityEffortRecord,
  EntityOwnershipRecord,
  CodeMetricsRepository,
} from '../../../../domain/code/codemaat/repositories/codemaat-metrics-repository';

interface AuthorChurnColumns {
  authorIndex: number;
  addedIndex: number;
  deletedIndex: number;
  commitsIndex: number;
}

interface FileCouplingColumns {
  file1Index: number;
  file2Index: number;
  couplingIndex: number;
  averageRevsIndex: number;
}

interface CodeChurnColumns {
  dateIndex: number;
  addedIndex: number;
  deletedIndex: number;
  commitsIndex: number;
}

export class CodeMaatMetricsCsvRepository implements CodeMetricsRepository {
  protected logger: Logger;
  protected dataDir: string;
  private readonly codeMaatRunDirectoryPattern = /^\d{4}-\d{2}-\d{2}_to_\d{4}-\d{2}-\d{2}$/;

  constructor(configuration: EnvironmentConfiguration, logger: Logger) {
    this.dataDir = configuration.getCodeMaatPath();
    this.logger = logger;
  }

  async getCodeChurn(options?: CodeMaatChurnOptions): Promise<CodeChurnResult> {
    try {
      const csvPath = path.join(
        this.resolveDataDirectory({ startDate: options?.startDate, endDate: options?.endDate }),
        'abs-churn.csv'
      );

      this.logger.info(
        `Reading code churn from ${csvPath}` +
          (options?.startDate ? ` from ${options.startDate}` : '') +
          (options?.endDate ? ` to ${options.endDate}` : '')
      );

      if (!fs.existsSync(csvPath)) {
        this.logger.warn(`Code churn file not found: ${csvPath}`);
        return this.emptyCodeChurnResult(options);
      }

      const content = fs.readFileSync(csvPath, 'utf-8');
      const rows = parseCsvRows(content, { delimiter: ',', trim: true });

      if (rows.length < 2) {
        return this.emptyCodeChurnResult(options);
      }

      const columns = this.findCodeChurnColumns(rows[0]);
      if (!columns) {
        this.logger.warn('Invalid code churn CSV format. Missing required columns.');
        return this.emptyCodeChurnResult(options);
      }

      const startDate = options?.startDate ? this.toDateOnly(options.startDate) : undefined;
      const endDate = options?.endDate ? this.toDateOnly(options.endDate) : undefined;
      const data: CodeChurn[] = [];

      for (const row of rows.slice(1)) {
        const entry = this.parseCodeChurnRow(row, columns, startDate, endDate);
        if (entry) {
          data.push(entry);
        }
      }

      this.logger.info(`Parsed ${data.length} code churn records`);

      return {
        data,
        startDate: options?.startDate,
        endDate: options?.endDate,
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to read code churn: ${errorMsg}`);
      throw error;
    }
  }

  private findCodeChurnColumns(header: string[]): CodeChurnColumns | null {
    const dateIndex = header.indexOf('date') >= 0 ? header.indexOf('date') : header.indexOf('Date');
    const addedIndex = header.findIndex(
      (column) =>
        column.toLowerCase().includes('added') || column.toLowerCase().includes('insertions')
    );
    const deletedIndex = header.findIndex(
      (column) =>
        column.toLowerCase().includes('deleted') || column.toLowerCase().includes('deletions')
    );
    const commitsIndex = header.findIndex((column) => column.toLowerCase().includes('commit'));

    if (dateIndex < 0 || addedIndex < 0 || deletedIndex < 0) {
      return null;
    }

    return { dateIndex, addedIndex, deletedIndex, commitsIndex };
  }

  private parseCodeChurnRow(
    row: string[],
    columns: CodeChurnColumns,
    startDate?: string,
    endDate?: string
  ): CodeChurn | null {
    if (row.length <= Math.max(columns.dateIndex, columns.addedIndex, columns.deletedIndex)) {
      return null;
    }

    const date = row[columns.dateIndex];
    const added = parseInt(row[columns.addedIndex], 10);
    const deleted = parseInt(row[columns.deletedIndex], 10);

    if (isNaN(added) || isNaN(deleted)) {
      return null;
    }
    if (startDate && date < startDate) {
      return null;
    }
    if (endDate && date > endDate) {
      return null;
    }

    const commits = columns.commitsIndex >= 0 ? parseInt(row[columns.commitsIndex], 10) || 0 : 1;
    return { date, added, deleted, commits };
  }

  private emptyCodeChurnResult(options?: CodeMaatChurnOptions): CodeChurnResult {
    return {
      data: [],
      startDate: options?.startDate,
      endDate: options?.endDate,
    };
  }

  async getCodeChurnHistory(options?: CodeMaatChurnOptions): Promise<CodeMaatCodeChurnEntry[]> {
    return [
      {
        fetchedAt: new Date(0).toISOString(),
        data: await this.getCodeChurn(options),
      },
    ];
  }

  async getAuthorChurn(
    options?: CodeMaatChurnOptions & { authors?: string[] }
  ): Promise<AuthorChurnRecord[]> {
    try {
      const csvPath = path.join(
        this.resolveDataDirectory({ startDate: options?.startDate, endDate: options?.endDate }),
        'author-churn.csv'
      );

      this.logger.info(`Reading author churn from ${csvPath}`);

      if (!fs.existsSync(csvPath)) {
        this.logger.warn(`Author churn file not found: ${csvPath}`);
        return [];
      }

      const content = fs.readFileSync(csvPath, 'utf-8');
      const delimiter = detectCsvDelimiter(content.split('\n')[0] ?? '');
      const rows = parseCsvRows(content, { delimiter, trim: true });

      if (rows.length < 2) {
        return [];
      }

      const columns = this.findAuthorChurnColumns(rows[0]);
      if (!columns) {
        this.logger.warn('Invalid author churn CSV format. Missing required columns.');
        return [];
      }

      const authorFilter = this.resolveAuthorFilter(options?.authors);
      const data: AuthorChurnRecord[] = [];
      for (const row of rows.slice(1)) {
        const record = this.parseAuthorChurnRow(row, columns, authorFilter);
        if (record) {
          data.push(record);
        }
      }

      this.logger.info(`Parsed ${data.length} author churn records`);
      return data;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to read author churn: ${errorMsg}`);
      throw error;
    }
  }

  private findAuthorChurnColumns(header: string[]): AuthorChurnColumns | null {
    const authorIndex = header.findIndex((column) => column.toLowerCase() === 'author');
    const addedIndex = header.findIndex(
      (column) =>
        column.toLowerCase().includes('added') || column.toLowerCase().includes('insertions')
    );
    const deletedIndex = header.findIndex(
      (column) =>
        column.toLowerCase().includes('deleted') || column.toLowerCase().includes('deletions')
    );
    const commitsIndex = header.findIndex((column) => column.toLowerCase().includes('commit'));

    if (authorIndex < 0 || addedIndex < 0 || deletedIndex < 0) {
      return null;
    }

    return { authorIndex, addedIndex, deletedIndex, commitsIndex };
  }

  private resolveAuthorFilter(authors?: string[]): Set<string> | undefined {
    return authors ? new Set(authors.map((author) => author.toLowerCase())) : undefined;
  }

  private parseAuthorChurnRow(
    row: string[],
    columns: AuthorChurnColumns,
    authorFilter?: Set<string>
  ): AuthorChurnRecord | null {
    if (row.length <= Math.max(columns.authorIndex, columns.addedIndex, columns.deletedIndex)) {
      return null;
    }

    const author = row[columns.authorIndex];
    const added = parseInt(row[columns.addedIndex], 10);
    const deleted = parseInt(row[columns.deletedIndex], 10);

    if (!author || isNaN(added) || isNaN(deleted)) {
      return null;
    }
    if (authorFilter && !authorFilter.has(author.toLowerCase())) {
      return null;
    }

    const commits = columns.commitsIndex >= 0 ? parseInt(row[columns.commitsIndex], 10) || 0 : 1;
    return { author, added, deleted, commits };
  }

  async getFileCoupling(options?: CodeMaatEntityFilterOptions): Promise<FileCoupling[]> {
    try {
      const csvPath = path.join(
        this.resolveDataDirectory({ startDate: options?.startDate, endDate: options?.endDate }),
        'coupling.csv'
      );

      this.logger.info(`Reading file coupling from ${csvPath}`);

      if (!fs.existsSync(csvPath)) {
        this.logger.warn(`File coupling CSV not found: ${csvPath}`);
        return [];
      }

      const content = fs.readFileSync(csvPath, 'utf-8');
      const delimiter = detectCsvDelimiter(content.split('\n')[0] ?? '');
      const rows = parseCsvRows(content, { delimiter, trim: true });

      if (rows.length < 2) {
        return [];
      }

      const columns = this.findFileCouplingColumns(rows[0]);
      if (!columns) {
        this.logger.warn('Invalid file coupling CSV format. Missing required columns.');
        return [];
      }

      const coupleData: FileCoupling[] = [];
      for (const row of rows.slice(1)) {
        const entry = this.parseFileCouplingRow(row, columns, options);
        if (entry) {
          coupleData.push(entry);
        }
      }

      this.logger.info(`Parsed ${coupleData.length} file coupling relationships`);

      return this.sortAndLimitCoupling(coupleData, options);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to read file coupling: ${errorMsg}`);
      throw error;
    }
  }

  private findFileCouplingColumns(header: string[]): FileCouplingColumns | null {
    const file1Index = header.findIndex(
      (column) =>
        column.toLowerCase() === 'entity' ||
        column.toLowerCase() === 'file1' ||
        column.toLowerCase() === 'entity1'
    );
    const file2Index = header.findIndex(
      (column) =>
        column.toLowerCase() === 'coupled' ||
        column.toLowerCase() === 'file2' ||
        column.toLowerCase() === 'entity2'
    );
    const couplingIndex = header.findIndex(
      (column) =>
        column.toLowerCase() === 'degree' ||
        column.toLowerCase() === 'coupling_strength' ||
        column.toLowerCase() === 'strength'
    );
    const averageRevsIndex = header.findIndex((column) =>
      column.toLowerCase().includes('average-revs')
    );

    if (file1Index < 0 || file2Index < 0 || couplingIndex < 0) {
      return null;
    }

    return { file1Index, file2Index, couplingIndex, averageRevsIndex };
  }

  private parseFileCouplingRow(
    row: string[],
    columns: FileCouplingColumns,
    options?: CodeMaatEntityFilterOptions
  ): FileCoupling | null {
    if (row.length <= Math.max(columns.file1Index, columns.file2Index, columns.couplingIndex)) {
      return null;
    }

    const entity = row[columns.file1Index];
    const coupled = row[columns.file2Index];
    const degree = parseInt(row[columns.couplingIndex], 10) || 0;
    const averageRevs =
      columns.averageRevsIndex >= 0 ? parseInt(row[columns.averageRevsIndex], 10) || 0 : 0;

    if (!this.matchesCouplingFilters(entity, coupled, options)) {
      return null;
    }
    if (options?.minCoupling !== undefined && degree < options.minCoupling) {
      return null;
    }

    return { entity, coupled, degree, averageRevs };
  }

  private sortAndLimitCoupling(
    coupleData: FileCoupling[],
    options?: CodeMaatEntityFilterOptions
  ): FileCoupling[] {
    const sorted =
      options?.sortBy === 'degree'
        ? [...coupleData].sort((a, b) => b.degree - a.degree)
        : coupleData;
    return this.limitRows(sorted, options?.top);
  }

  async getFileCouplingHistory(
    options?: CodeMaatEntityFilterOptions
  ): Promise<CodeMaatFileCouplingEntry[]> {
    return [
      {
        fetchedAt: new Date(0).toISOString(),
        data: await this.getFileCoupling(options),
      },
    ];
  }

  async getLayeredCoupling(options?: CodeMaatEntityFilterOptions): Promise<LayeredCoupling[]> {
    try {
      const records = this.readCsvRecords('coupling-layers.csv', this.resolveDataDirectory());

      const coupledData = records
        .map((record) => ({
          entity: String(record.entity || record.file1 || record.entity1 || ''),
          coupled: String(record.coupled || record.file2 || record.entity2 || ''),
          degree: this.toNumber(record.degree || record.coupling_strength || record.strength),
          averageRevs: this.toNumber(record['average-revs'] || record.average_revs),
        }))
        .filter((row) => row.entity.length > 0 && row.coupled.length > 0)
        .filter((row) => this.matchesCouplingFilters(row.entity, row.coupled, options))
        .sort((a, b) => b.degree - a.degree);

      return this.limitRows(coupledData, options?.top);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to read layered coupling: ${errorMsg}`);
      throw error;
    }
  }

  async getLayeredCouplingHistory(
    options?: CodeMaatEntityFilterOptions
  ): Promise<CodeMaatLayeredCouplingEntry[]> {
    return [
      {
        fetchedAt: new Date(0).toISOString(),
        data: await this.getLayeredCoupling(options),
      },
    ];
  }

  async analyze(options?: {
    startDate?: string;
    endDate?: string;
    ignorePatterns?: string[];
  }): Promise<CodemaatAnalysisResult> {
    try {
      this.logger.info('Running CodeMaat analysis');

      const [churn, coupling] = await Promise.all([
        this.getCodeChurn({
          startDate: options?.startDate,
          endDate: options?.endDate,
        }),
        this.getFileCoupling({ ignorePatterns: options?.ignorePatterns }),
      ]);

      const result: CodemaatAnalysisResult = {
        churn,
        coupling,
      };

      this.logger.info('CodeMaat analysis completed');

      return result;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`CodeMaat analysis failed: ${errorMsg}`);
      throw error;
    }
  }

  async getEntityChurn(options?: CodeMaatEntityFilterOptions): Promise<EntityChurnRecord[]> {
    try {
      const records = this.readCsvRecords('entity-churn.csv', this.resolveDataDirectory());

      return records
        .map((record) => ({
          entity: String(record.entity || ''),
          added: this.toNumber(record.added),
          deleted: this.toNumber(record.deleted),
          commits: this.toNumber(record.commits),
        }))
        .filter((row) => row.entity.length > 0)
        .filter((row) => this.matchesEntityFilters(row.entity, options))
        .sort((a, b) => b.added + b.deleted - (a.added + a.deleted))
        .slice(0, this.resolveLimit(options?.top, Number.POSITIVE_INFINITY));
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to read entity churn: ${errorMsg}`);
      throw error;
    }
  }

  async getEntityChurnHistory(
    options?: CodeMaatEntityFilterOptions
  ): Promise<CodeMaatEntityChurnEntry[]> {
    return [
      {
        fetchedAt: new Date(0).toISOString(),
        data: await this.getEntityChurn(options),
      },
    ];
  }

  async getEntityEffort(options?: CodeMaatEntityFilterOptions): Promise<EntityEffortRecord[]> {
    try {
      const records = this.readCsvRecords('entity-effort.csv', this.resolveDataDirectory());

      const effortByEntity = new Map<string, number>();

      records
        .map((record) => ({
          entity: String(record.entity || ''),
          'total-revs': this.toNumber(record['total-revs'] || record.total_revs || record.revs),
        }))
        .filter((row) => row.entity.length > 0)
        .filter((row) => this.matchesEntityFilters(row.entity, options))
        .forEach((row) => {
          effortByEntity.set(
            row.entity,
            Math.max(effortByEntity.get(row.entity) ?? 0, row['total-revs'])
          );
        });

      return Array.from(effortByEntity, ([entity, totalRevs]) => ({
        entity,
        'total-revs': totalRevs,
      }))
        .sort((a, b) => b['total-revs'] - a['total-revs'])
        .slice(0, this.resolveLimit(options?.top, Number.POSITIVE_INFINITY));
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to read entity effort: ${errorMsg}`);
      throw error;
    }
  }

  async getEntityEffortHistory(
    options?: CodeMaatEntityFilterOptions
  ): Promise<CodeMaatEntityEffortEntry[]> {
    return [
      {
        fetchedAt: new Date(0).toISOString(),
        data: await this.getEntityEffort(options),
      },
    ];
  }

  async getEntityOwnership(
    options: CodeMaatEntityFilterOptions & { select: 'authors' }
  ): Promise<string[]>;
  async getEntityOwnership(options?: CodeMaatEntityFilterOptions): Promise<EntityOwnershipRecord[]>;
  async getEntityOwnership(
    options?: CodeMaatEntityFilterOptions
  ): Promise<EntityOwnershipRecord[] | string[]> {
    try {
      const records = this.readCsvRecords('entity-ownership.csv', this.resolveDataDirectory());

      const rows = records
        .map((record) => ({
          entity: String(record.entity || ''),
          author: String(record.author || ''),
          added: this.toNumber(record.added),
          deleted: this.toNumber(record.deleted),
        }))
        .filter((row) => row.entity.length > 0 && row.author.length > 0)
        .filter((row) => this.matchesEntityFilters(row.entity, options))
        .filter((row) => {
          const authors = normalizePatternList(options?.authors).map((author) =>
            author.toLowerCase()
          );
          return authors.length === 0 || authors.includes(row.author.toLowerCase());
        })
        .sort((a, b) => b.added + b.deleted - (a.added + a.deleted));

      if (options?.select === 'authors') {
        return Array.from(
          new Set(rows.map((row) => row.author).filter((author) => author.length > 0))
        ).sort((a, b) => a.localeCompare(b));
      }

      return rows.slice(0, this.resolveLimit(options?.top, Number.POSITIVE_INFINITY));
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to read entity ownership: ${errorMsg}`);
      throw error;
    }
  }

  async getEntityOwnershipHistory(
    options?: CodeMaatEntityFilterOptions
  ): Promise<CodeMaatEntityOwnershipEntry[]> {
    if (options?.select === 'authors') {
      return [];
    }

    return [
      {
        fetchedAt: new Date(0).toISOString(),
        data: await this.getEntityOwnership(options),
      },
    ];
  }

  protected readCsvRecords(
    fileName: string,
    dataDirectory?: string
  ): Array<Record<string, string>> {
    const csvPath = path.join(dataDirectory || this.resolveDataDirectory(), fileName);

    if (!fs.existsSync(csvPath)) {
      this.logger.warn(`CSV file not found: ${csvPath}`);
      return [];
    }

    const content = fs.readFileSync(csvPath, 'utf-8');
    const delimiter = detectCsvDelimiter(content.split('\n')[0] ?? '');
    return parseCsvRecords(content, delimiter);
  }

  protected toNumber(value: string | number | undefined): number {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : 0;
    }

    if (typeof value === 'string') {
      const numeric = Number(value);
      return Number.isFinite(numeric) ? numeric : 0;
    }

    return 0;
  }

  protected toDateOnly(value: string): string {
    const parsed = new Date(value);
    if (Number.isFinite(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }

    return value.split('T')[0];
  }

  protected limitRows<Row>(rows: Row[], top?: string | number): Row[] {
    const limit = this.resolveLimit(top, Number.POSITIVE_INFINITY);
    return rows.slice(0, limit);
  }

  protected resolveLimit(top: string | number | undefined, fallback: number): number {
    if (top === undefined || top === null || top === '') {
      return fallback;
    }

    const parsed = Number(top);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  protected matchesEntityFilters(entity: string, options?: CodeMaatEntityFilterOptions): boolean {
    if (!entity) {
      return false;
    }

    const ignorePatterns = normalizePatternList(options?.ignorePatterns);
    const includePatterns = normalizePatternList(options?.includePatterns);

    if (ignorePatterns.some((pattern) => this.matchesPattern(entity, pattern))) {
      return false;
    }

    if (
      includePatterns.length > 0 &&
      !includePatterns.some((pattern) => this.matchesPattern(entity, pattern))
    ) {
      return false;
    }

    return true;
  }

  protected matchesCouplingFilters(
    entity: string,
    coupled: string,
    options?: CodeMaatEntityFilterOptions
  ): boolean {
    const ignorePatterns = normalizePatternList(options?.ignorePatterns);
    const includePatterns = normalizePatternList(options?.includePatterns);

    if (
      ignorePatterns.some(
        (pattern) => this.matchesPattern(entity, pattern) || this.matchesPattern(coupled, pattern)
      )
    ) {
      return false;
    }

    if (includePatterns.length === 0) {
      return true;
    }

    return includePatterns.some(
      (pattern) => this.matchesPattern(entity, pattern) || this.matchesPattern(coupled, pattern)
    );
  }

  private matchesPattern(entity: string, pattern: string): boolean {
    return matchesPathPattern(entity, pattern);
  }

  protected resolveDataDirectory(range?: { startDate?: string; endDate?: string }): string {
    const directoryByRange = this.resolveDirectoryByRange(range);
    if (directoryByRange) {
      return directoryByRange;
    }

    const latestRunDirectory = this.resolveLatestRunDirectory();
    if (latestRunDirectory) {
      return latestRunDirectory;
    }

    return this.dataDir;
  }

  private resolveDirectoryByRange(range?: { startDate?: string; endDate?: string }): string | null {
    if (!range?.startDate || !range?.endDate) {
      return null;
    }

    const startDate = this.toDateOnly(range.startDate);
    const endDate = this.toDateOnly(range.endDate);
    const expectedDirectory = path.join(this.dataDir, `${startDate}_to_${endDate}`);

    return fs.existsSync(expectedDirectory) ? expectedDirectory : null;
  }

  private resolveLatestRunDirectory(): string | null {
    if (!fs.existsSync(this.dataDir)) {
      return null;
    }

    const runDirectories = fs
      .readdirSync(this.dataDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && this.codeMaatRunDirectoryPattern.test(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => b.localeCompare(a));

    if (runDirectories.length === 0) {
      return null;
    }

    return path.join(this.dataDir, runDirectories[0]);
  }
}
