import type { Repository } from '../../../infrastructure';
import type { Logger } from '@smmachine/utils';
import type {
  WorkflowJobJsonResponse,
  WorkflowJsonResponse,
} from '../../../providers/github/github-response-types';
import type { PipelineJob, PipelineRun } from '../pipeline-types';
import { shouldIncludeTimestampForWeekendsMode } from '../../metric-samples';
import type { TimeZoneProvider } from '../../../infrastructure/timezone-provider';
import type { RawFilter } from '../../../infrastructure/parse-raw-filters-repository';
import { ParseRawFiltersRepository } from '../../../infrastructure/parse-raw-filters-repository';
import type {
  PipelinesRepository,
  LoadPipelinesOptions,
} from '../repositories/pipeline-repository';
import { PipelineMapToDomainRepository } from '../../../providers/github/pipeline-map-to-domain-repository';

type PipelineRunFilterContext = {
  start: number;
  end: number;
  weekends?: LoadPipelinesOptions['weekends'];
  workflowPath?: string;
  selectedStatuses: string[];
  selectedConclusions: string[];
  selectedBranches: string[];
  selectedEvents: string[];
};

export class CachedPipelinesRepository
  extends ParseRawFiltersRepository
  implements PipelinesRepository
{
  private mapToDomain = new PipelineMapToDomainRepository();

  constructor(
    private pipelineRunRepository: Repository<WorkflowJsonResponse>,
    private pipelineJobsRepository: Repository<WorkflowJobJsonResponse>,
    protected logger: Logger,
    private tz: TimeZoneProvider
  ) {
    super();
  }

  async loadPipelines(
    options: LoadPipelinesOptions = { includeJobs: true }
  ): Promise<PipelineRun[]> {
    const runs = await this.pipelineRunRepository.loadAll();
    const pipelineRunsFromDomain = runs.map(this.mapToDomain.mapPipelinesToDomain);

    this.logger.info(`Loaded ${pipelineRunsFromDomain.length} pipeline runs from repository cache`);

    const pipelineRuns = this.filterRuns(pipelineRunsFromDomain, options);
    const selectedJobNames = this.normalizeJobNames(options.jobNames, options.jobName);
    const excludedJobNames = this.normalizeJobNames(undefined, options.excludeJobName);
    const targetJobConclusion = options.jobConclusion?.trim().toLowerCase();
    const rawFilters = this.parseRawFilters(options.rawFilters);
    const needsJobs =
      options.includeJobs !== false ||
      selectedJobNames.length > 0 ||
      Boolean(targetJobConclusion) ||
      rawFilters.length > 0;

    if (!needsJobs) {
      return this.applyRawFilters(pipelineRuns, rawFilters);
    }

    const jobs = await this.loadPipelineJobs();
    if (jobs.length === 0 || pipelineRuns.length === 0) {
      if (selectedJobNames.length > 0 || targetJobConclusion) {
        return [];
      }
      const filteredRuns = this.applyRawFilters(pipelineRuns, rawFilters);
      return options.includeJobs === false ? filteredRuns.map(this.withoutJobs) : filteredRuns;
    }

    const runsById = new Map<string, PipelineRun>();
    for (const run of pipelineRuns) {
      runsById.set(String(run.id), run);
    }

    for (const job of jobs) {
      const run = runsById.get(String(job.runId));
      if (!run) {
        continue;
      }

      if (!run.jobs) {
        run.jobs = [];
      }

      run.jobs.push(job);
    }

    const jobFilteredRuns = this.filterRunsByJobs(
      pipelineRuns,
      selectedJobNames,
      excludedJobNames,
      targetJobConclusion
    );

    const namedFilteredRuns =
      selectedJobNames.length === 0 && excludedJobNames.length === 0 && !targetJobConclusion
        ? jobFilteredRuns
        : jobFilteredRuns.map((run) => ({
            ...run,
            jobs: this.filterJobs(
              run.jobs || [],
              selectedJobNames,
              excludedJobNames,
              targetJobConclusion
            ),
          }));

    const rawFilteredRuns = this.applyRawFilters(namedFilteredRuns, rawFilters);
    return options.includeJobs === false ? rawFilteredRuns.map(this.withoutJobs) : rawFilteredRuns;
  }

  async loadPipelineJobs(): Promise<PipelineJob[]> {
    const jobs = await this.pipelineJobsRepository.loadAll();
    return jobs.map(this.mapToDomain.mapPipelineJobsToDomain);
  }

  private normalizeJobNames(jobNames?: string[], jobName?: string | string[]): string[] {
    const rawJobNames = Array.isArray(jobName)
      ? jobName.flatMap((name) => this.parseCsvList(name))
      : this.parseCsvList(jobName);

    return [...(jobNames || []), ...rawJobNames]
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean);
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

  private filterRuns(runs: PipelineRun[], options: LoadPipelinesOptions): PipelineRun[] {
    const context: PipelineRunFilterContext = {
      start: options.startDate ? this.toDateBoundaryTimestamp(options.startDate, 'start') : 0,
      end: options.endDate ? this.toDateBoundaryTimestamp(options.endDate, 'end') : 0,
      weekends: options.weekends,
      workflowPath: options.workflowPath,
      selectedStatuses: this.parseCsvList(options.status).map((item) => item.toLowerCase()),
      selectedConclusions: this.parseCsvList(options.conclusion).map((item) => item.toLowerCase()),
      selectedBranches: this.parseCsvList(options.targetBranch),
      selectedEvents: this.parseCsvList(options.event),
    };

    const filteredRuns = runs.filter((run) => this.matchesRunFilters(run, context));

    if (options.sort_by?.created_at) {
      return this.sortRunsByMetricDate(filteredRuns, options.sort_by.created_at);
    }

    return filteredRuns;
  }

  private matchesRunFilters(run: PipelineRun, context: PipelineRunFilterContext): boolean {
    if (!this.matchesRunDateRange(run, context.start, context.end)) {
      return false;
    }
    if (
      !shouldIncludeTimestampForWeekendsMode(
        this.getRunMetricDate(run),
        context.weekends,
        (dateString) => this.isWeekday(dateString)
      )
    ) {
      return false;
    }
    if (context.workflowPath && run.path !== context.workflowPath) {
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
    if (!this.matchesSelectedValue(run.branch || '', context.selectedBranches)) {
      return false;
    }
    return this.matchesSelectedValue(run.event || '', context.selectedEvents);
  }

  private matchesRunDateRange(run: PipelineRun, start: number, end: number): boolean {
    if (!start && !end) {
      return true;
    }
    const runTimestamp = this.toTimestamp(this.getRunMetricDate(run));
    if (start && runTimestamp < start) return false;
    if (end && runTimestamp > end) return false;
    return true;
  }

  private matchesSelectedValue(value: string, selected: string[]): boolean {
    return selected.length === 0 || selected.includes(value);
  }

  private isWeekday(dateString?: string): boolean {
    if (!dateString) {
      return true;
    }

    const dateKey = this.tz.getDateKey(dateString);
    const [year, month, day] = dateKey.split('-').map(Number);
    const timezoneDay = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
    return timezoneDay >= 1 && timezoneDay <= 5;
  }

  private filterRunsByJobs(
    runs: PipelineRun[],
    selectedJobNames: string[],
    excludedJobNames: string[],
    targetJobConclusion?: string
  ): PipelineRun[] {
    if (selectedJobNames.length === 0 && excludedJobNames.length === 0 && !targetJobConclusion) {
      return runs;
    }

    return runs.filter(
      (run) =>
        this.filterJobs(run.jobs || [], selectedJobNames, excludedJobNames, targetJobConclusion)
          .length > 0
    );
  }

  private filterJobs(
    jobs: PipelineJob[],
    selectedJobNames: string[],
    excludedJobNames: string[],
    targetJobConclusion?: string
  ): PipelineJob[] {
    return jobs
      .filter(
        (job) =>
          selectedJobNames.length === 0 || selectedJobNames.includes((job.name || '').toLowerCase())
      )
      .filter((job) => !excludedJobNames.includes((job.name || '').toLowerCase()))
      .filter((job) => {
        if (!targetJobConclusion) {
          return true;
        }

        return (job.conclusion || '').toLowerCase() === targetJobConclusion;
      });
  }

  private applyRawFilters(runs: PipelineRun[], rawFilters: RawFilter[]): PipelineRun[] {
    if (rawFilters.length === 0) {
      return runs;
    }

    return runs.flatMap((run) => {
      const runWithoutJobs = { ...run };
      delete runWithoutJobs.jobs;

      const jobs = run.jobs || [];
      const matchesAtAnyLayer = rawFilters.every(
        (filter) =>
          this.matchesRawFilters(runWithoutJobs, [filter]) ||
          jobs.some((job) => this.matchesRawFilters(job, [filter]))
      );
      const jobRelevantFilters = rawFilters.filter((filter) =>
        jobs.some((job) => this.collectRawFilterValues(job, filter.key).length > 0)
      );
      const filteredJobs =
        jobRelevantFilters.length > 0
          ? jobs.filter((job) => this.matchesRawFilters(job, jobRelevantFilters))
          : jobs;

      if (!matchesAtAnyLayer) {
        return [];
      }

      if (!run.jobs) {
        return [run];
      }

      return [{ ...run, jobs: filteredJobs }];
    });
  }

  private withoutJobs(run: PipelineRun): PipelineRun {
    const runWithoutJobs = { ...run };
    delete runWithoutJobs.jobs;
    return runWithoutJobs;
  }

  private getRunMetricDate(run: PipelineRun): string | undefined {
    return run.completedAt || run.createdAt;
  }

  private toTimestamp(value?: string): number {
    if (!value) {
      return 0;
    }

    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private toDateBoundaryTimestamp(value: string, boundary: 'start' | 'end'): number {
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (isDateOnly) {
      const d =
        boundary === 'end'
          ? this.tz.getEndOfDayBoundary(value)
          : this.tz.getStartOfDayBoundary(value);
      return d.getTime();
    }

    const isoWeekMatch = value.match(/^(\d{4})-W(\d{2})$/);
    if (isoWeekMatch) {
      const year = Number(isoWeekMatch[1]);
      const week = Number(isoWeekMatch[2]);
      const weekBoundary = this.getIsoWeekBoundaryDate(year, week, boundary);
      if (weekBoundary) {
        return weekBoundary.getTime();
      }
    }

    return this.toTimestamp(value);
  }

  private getIsoWeekBoundaryDate(
    year: number,
    week: number,
    boundary: 'start' | 'end'
  ): Date | undefined {
    const weekStart = this.getIsoWeekStartDate(year, week);
    if (!weekStart) {
      return undefined;
    }

    const boundaryDate = new Date(weekStart);
    if (boundary === 'end') {
      boundaryDate.setUTCDate(boundaryDate.getUTCDate() + 6);
      return this.tz.getEndOfDayBoundary(boundaryDate.toISOString().slice(0, 10));
    }

    return this.tz.getStartOfDayBoundary(boundaryDate.toISOString().slice(0, 10));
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

  private sortRunsByMetricDate(runs: PipelineRun[], direction: 'asc' | 'desc'): PipelineRun[] {
    const sortDirection = direction === 'asc' ? 1 : -1;
    return [...runs].sort(
      (a, b) =>
        (this.toTimestamp(this.getRunMetricDate(a)) - this.toTimestamp(this.getRunMetricDate(b))) *
        sortDirection
    );
  }
}
