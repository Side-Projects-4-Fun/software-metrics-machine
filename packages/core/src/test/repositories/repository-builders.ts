import { shouldIncludeTimestampForWeekendsMode } from '../../domain/metric-samples';
import type {
  PairingCommitQuery,
  PairingCommitsRepository,
  ReadChangeRequestsRepository,
  Repository,
  PipelineJob,
  PipelineRun,
  ChangeRequestDetails,
  ChangeRequestFilters,
} from '../../index';
import type { Commit } from '../../domain-types';
import type {
  PipelinesRepository,
  LoadPipelinesOptions,
} from '../../domain/pipelines/repositories/pipeline-repository';

/**
 * Builder for creating an in-memory ReadChangeRequestsRepository.
 * Returns a real implementation — no vi.fn() mocks.
 *
 * Usage:
 *   const repo = new ReadChangeRequestsRepositoryBuilder()
 *     .withChangeRequests([changeRequest1, changeRequest2])
 *     .build();
 *
 *   const service = new DefaultChangeRequestsService(repo);
 *
 * If the test needs to spy on method calls, wrap with vi.fn() in the test:
 *   const repo = new ReadChangeRequestsRepositoryBuilder()
 *     .withChangeRequests([changeRequest1, changeRequest2])
 *     .build();
 *   vi.spyOn(repo, 'loadChangeRequestsWithFilters');
 */
export class ReadChangeRequestsRepositoryBuilder {
  private changeRequests: ChangeRequestDetails[] = [];

  withChangeRequests(changeRequests: ChangeRequestDetails[]): this {
    this.changeRequests = changeRequests;
    return this;
  }

  build(): ReadChangeRequestsRepository {
    return {
      loadChangeRequestsWithFilters: async (
        filters?: ChangeRequestFilters
      ): Promise<ChangeRequestDetails[]> => {
        return this.changeRequests.filter((changeRequest) =>
          shouldIncludeTimestampForWeekendsMode(
            changeRequest.mergedAt || changeRequest.closedAt || changeRequest.createdAt,
            filters?.cleaning?.weekends,
            (dateString) => this.isWeekday(dateString)
          )
        );
      },
    };
  }

  private isWeekday(dateString?: string): boolean {
    if (!dateString) {
      return true;
    }

    const day = new Date(dateString).getUTCDay();
    return day >= 1 && day <= 5;
  }
}

/**
 * Builder for creating an in-memory PipelinesRepository.
 * Returns a real implementation — no vi.fn() mocks.
 *
 * Usage:
 *   const repo = new PipelinesRepositoryBuilder()
 *     .withPipelineRuns([run1, run2])
 *     .build();
 *
 *   const service = new DefaultPipelinesService(repo);
 */
type PipelineBuilderFilterContext = {
  start: number;
  end: number;
  weekends?: LoadPipelinesOptions['weekends'];
  workflowPath?: string;
  selectedBranches: string[];
  selectedStatuses: string[];
  selectedConclusions: string[];
  selectedEvents: string[];
};

export class PipelinesRepositoryBuilder {
  private runs: PipelineRun[] = [];

  withPipelineRuns(runs: PipelineRun[]): this {
    this.runs = runs;
    return this;
  }

  build(): PipelinesRepository {
    return {
      loadPipelines: async (options?: LoadPipelinesOptions) => this.loadPipelines(options),
      loadPipelineJobs: function (): Promise<PipelineJob[]> {
        throw new Error('Function not implemented.');
      },
    };
  }

  private loadPipelines(options: LoadPipelinesOptions = { includeJobs: true }): PipelineRun[] {
    const selectedJobNames = this.parseCsvList(options.jobName)
      .concat(options.jobNames || [])
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean);
    const targetJobConclusion = options.jobConclusion?.trim().toLowerCase();
    const context: PipelineBuilderFilterContext = {
      start: options.startDate ? this.toDateBoundaryTimestamp(options.startDate, 'start') : 0,
      end: options.endDate ? this.toDateBoundaryTimestamp(options.endDate, 'end') : 0,
      weekends: options.weekends,
      workflowPath: options.workflowPath,
      selectedBranches: this.parseCsvList(options.targetBranch),
      selectedStatuses: this.parseCsvList(options.status).map((status) => status.toLowerCase()),
      selectedConclusions: this.parseCsvList(options.conclusion).map((conclusion) =>
        conclusion.toLowerCase()
      ),
      selectedEvents: this.parseCsvList(options.event),
    };

    let runs = this.runs.filter((run) => this.matchesRunFilters(run, context));

    if (selectedJobNames.length > 0 || targetJobConclusion) {
      runs = this.filterRunJobs(runs, selectedJobNames, targetJobConclusion);
    } else {
      runs = this.cloneRuns(runs);
    }

    if (options.includeJobs === false) {
      return runs.map(({ jobs: _jobs, ...run }) => run);
    }

    return runs;
  }

  private matchesRunFilters(run: PipelineRun, context: PipelineBuilderFilterContext): boolean {
    if (!this.matchesRunDateRange(run, context.start, context.end)) {
      return false;
    }
    if (
      !shouldIncludeTimestampForWeekendsMode(
        run.completedAt || run.createdAt,
        context.weekends,
        (dateString) => this.isWeekday(dateString)
      )
    ) {
      return false;
    }
    if (context.workflowPath && run.path !== context.workflowPath) {
      return false;
    }
    if (!this.matchesSelectedValue(run.branch || '', context.selectedBranches)) {
      return false;
    }
    if (!this.matchesSelectedValue((run.status || '').toLowerCase(), context.selectedStatuses)) {
      return false;
    }
    if (
      !this.matchesSelectedValue((run.conclusion || '').toLowerCase(), context.selectedConclusions)
    ) {
      return false;
    }
    return this.matchesSelectedValue(run.event || '', context.selectedEvents);
  }

  private matchesRunDateRange(run: PipelineRun, start: number, end: number): boolean {
    if (!start && !end) {
      return true;
    }
    const runTimestamp = this.toTimestamp(run.completedAt || run.createdAt);
    if (start && runTimestamp < start) return false;
    if (end && runTimestamp > end) return false;
    return true;
  }

  private matchesSelectedValue(value: string, selected: string[]): boolean {
    return selected.length === 0 || selected.includes(value);
  }

  private filterRunJobs(
    runs: PipelineRun[],
    selectedJobNames: string[],
    targetJobConclusion?: string
  ): PipelineRun[] {
    return runs
      .map((run) => ({
        ...run,
        jobs: (run.jobs || [])
          .filter(
            (job) =>
              selectedJobNames.length === 0 ||
              selectedJobNames.includes((job.name || '').toLowerCase())
          )
          .filter((job) => {
            if (!targetJobConclusion) return true;
            return (job.conclusion || '').toLowerCase() === targetJobConclusion;
          }),
      }))
      .filter((run) => (run.jobs || []).length > 0);
  }

  private cloneRuns(runs: PipelineRun[]): PipelineRun[] {
    return runs.map((run) => ({ ...run, jobs: run.jobs ? [...run.jobs] : undefined }));
  }

  private parseCsvList(value?: string): string[] {
    if (!value) {
      return [];
    }

    return value
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  private toTimestamp(value?: string): number {
    if (!value) {
      return 0;
    }

    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private toDateBoundaryTimestamp(value: string, boundary: 'start' | 'end'): number {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return boundary === 'end'
        ? new Date(`${value}T23:59:59.999Z`).getTime()
        : new Date(`${value}T00:00:00.000Z`).getTime();
    }

    const isoWeekMatch = value.match(/^(\d{4})-W(\d{2})$/);
    if (isoWeekMatch) {
      const year = Number(isoWeekMatch[1]);
      const week = Number(isoWeekMatch[2]);
      const weekBoundary = this.getIsoWeekBoundaryTimestamp(year, week, boundary);
      if (weekBoundary !== undefined) {
        return weekBoundary;
      }
    }

    return this.toTimestamp(value);
  }

  private getIsoWeekBoundaryTimestamp(
    year: number,
    week: number,
    boundary: 'start' | 'end'
  ): number | undefined {
    const weekStart = this.getIsoWeekStartDate(year, week);
    if (!weekStart) {
      return undefined;
    }

    const boundaryDate = new Date(weekStart);
    if (boundary === 'end') {
      boundaryDate.setUTCDate(boundaryDate.getUTCDate() + 6);
      boundaryDate.setUTCHours(23, 59, 59, 999);
    } else {
      boundaryDate.setUTCHours(0, 0, 0, 0);
    }

    return boundaryDate.getTime();
  }

  private getIsoWeekStartDate(year: number, week: number): Date | undefined {
    if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1 || week > 53) {
      return undefined;
    }

    const january4th = new Date(Date.UTC(year, 0, 4, 12, 0, 0));
    const january4thDayOfWeek = january4th.getUTCDay() || 7;
    const week1Monday = new Date(january4th);
    week1Monday.setUTCDate(january4th.getUTCDate() - (january4thDayOfWeek - 1));

    const targetMonday = new Date(week1Monday);
    targetMonday.setUTCDate(week1Monday.getUTCDate() + (week - 1) * 7);

    return targetMonday;
  }

  private isWeekday(dateString?: string): boolean {
    if (!dateString) {
      return true;
    }

    const day = new Date(dateString).getUTCDay();
    return day >= 1 && day <= 5;
  }
}

/**
 * Builder for creating an in-memory Repository<Item>.
 * Returns a real implementation — no vi.fn() mocks.
 *
 * Usage:
 *   const repo = new RepositoryBuilder<Commit>()
 *     .withLoadAll([commit1, commit2])
 *     .build();
 *
 *   const service = new PairingIndexService(repo);
 */
export class RepositoryBuilder<Item> {
  private items: Item[] = [];
  private singleItem: Item | null = null;
  private existsResult: boolean = false;

  withLoadAll(items: Item[]): this {
    this.items = items;
    return this;
  }

  withLoad(item: Item | null): this {
    this.singleItem = item;
    return this;
  }

  withExists(exists: boolean): this {
    this.existsResult = exists;
    return this;
  }

  build(): Repository<Item> {
    return {
      save: async (_item: Item): Promise<void> => {},
      saveAll: async (_items: Item[]): Promise<void> => {},
      load: async () => this.singleItem,
      loadAll: async () => [...this.items],
      delete: async (): Promise<void> => {},
      exists: async () => this.existsResult,
    };
  }
}

export class PairingCommitsRepositoryBuilder {
  private commits: Commit[] = [];

  withCommits(commits: Commit[]): this {
    this.commits = commits;
    return this;
  }

  build(): PairingCommitsRepository {
    const commits = this.commits;
    return {
      iterateCommits: async function* (query: PairingCommitQuery = {}): AsyncGenerator<Commit> {
        for (const commit of commits) {
          if (!matchesPairingCommitQuery(commit, query)) {
            continue;
          }
          yield commit;
        }
      },
    };
  }
}

function matchesPairingCommitQuery(commit: Commit, query: PairingCommitQuery): boolean {
  if (query.startBoundary || query.endBoundary) {
    const commitDate = new Date(commit.timestamp);
    if (query.startBoundary && commitDate < new Date(query.startBoundary)) {
      return false;
    }
    if (query.endBoundary && commitDate > new Date(query.endBoundary)) {
      return false;
    }
  }

  const authorLower = commit.author.toLowerCase();
  const excludedAuthors = (query.excludedAuthors || []).map((author) => author.toLowerCase());
  if (excludedAuthors.includes(authorLower)) {
    return false;
  }

  const selectedAuthors = query.selectedAuthors || [];
  if (
    selectedAuthors.length > 0 &&
    !selectedAuthors.some((author) => author.toLowerCase() === authorLower)
  ) {
    return false;
  }

  return true;
}
