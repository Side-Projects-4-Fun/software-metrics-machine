import type { Logger } from '@smmachine/utils';
import type {
  JobMetrics,
  PipelineMetricOutlier,
  PipelineMetricOutlierItem,
  PipelineFilters,
  PipelineJob,
  PipelineMetrics,
  PipelineRun,
} from '../pipeline-types';
import { normalizeMatrixJobName } from '../matrix-job-name';
import type { TimeZoneProvider } from '../../../infrastructure';
import type {
  CleanedMetricSamples,
  MetricCleaningOptions,
  MetricMethod,
  MetricSample,
} from '../../metric-samples';
import {
  cleanMetricSamples,
  computeMetricSamples,
  shouldIncludeTimestampForWeekendsMode,
} from '../../metric-samples';
type JobConclusionCountField =
  | 'successCount'
  | 'failureCount'
  | 'cancelledCount'
  | 'timedOutCount'
  | 'actionRequiredCount'
  | 'skippedCount';

const JOB_CONCLUSION_FIELDS: Record<string, JobConclusionCountField> = {
  success: 'successCount',
  failure: 'failureCount',
  cancelled: 'cancelledCount',
  timed_out: 'timedOutCount',
  action_required: 'actionRequiredCount',
  skipped: 'skippedCount',
};

import type {
  DeploymentFrequencyRow,
  DeploymentFrequencyTarget,
  PipelinesService,
  PipelineDateFields,
} from '../service';

type RunFilterCriteria = {
  start: number;
  end: number;
  cleaning?: MetricCleaningOptions;
  workflowPath?: string;
  selectedStatuses: string[];
  selectedConclusions: string[];
  selectedBranches: string[];
  selectedEvents: string[];
};

export class PipelinesDataService implements PipelinesService {
  private tz: TimeZoneProvider;

  constructor(
    private runs: PipelineRun[],
    private deploymentTargets: DeploymentFrequencyTarget[],
    private logger: Logger,
    timeZoneProvider: TimeZoneProvider
  ) {
    this.tz = timeZoneProvider;
  }

  getRunMetricDate(run: PipelineDateFields): string | undefined {
    return run.completedAt || run.createdAt;
  }

  getRunDurationMinutes(run: PipelineDateFields): number | null {
    const jobDurations = (run.jobs || [])
      .map((job) => ({
        startedAt: this.toTimestamp(job.startedAt),
        completedAt: this.toTimestamp(job.completedAt),
      }))
      .filter(
        ({ startedAt, completedAt }) => startedAt > 0 && completedAt > 0 && completedAt >= startedAt
      );

    if (jobDurations.length > 0) {
      const startedAt = Math.min(...jobDurations.map((duration) => duration.startedAt));
      const completedAt = Math.max(...jobDurations.map((duration) => duration.completedAt));
      return (completedAt - startedAt) / (1000 * 60);
    }

    return null;
  }

  getDurationMinutes(startedAt?: string, completedAt?: string): number | null {
    const start = this.toTimestamp(startedAt);
    const end = this.toTimestamp(completedAt);
    if (start === 0 || end === 0 || end < start) {
      return null;
    }
    return (end - start) / (1000 * 60);
  }

  getPeriodKey(dateString: string | undefined, interval: 'day' | 'week' | 'month'): string {
    return this.tz.getIntervalKey(dateString, interval);
  }

  async getMetrics(
    filters?: PipelineFilters,
    method: MetricMethod = 'average'
  ): Promise<PipelineMetrics> {
    const filteredRuns = this.filterRuns(filters);

    const completedRuns = filteredRuns.filter((r) => r.conclusion);
    const successful = completedRuns.filter((r) => r.conclusion === 'success');
    const failed = completedRuns.filter((r) => r.conclusion === 'failure');

    const successRate =
      completedRuns.length > 0 ? (successful.length / completedRuns.length) * 100 : 0;

    const cleanedDurations = this.cleanPipelineSamples(
      this.extractDurationSamples(filteredRuns),
      filters?.cleaning
    );
    const averageDuration = computeMetricSamples(cleanedDurations.samples, method);

    this.logger.info(
      `Pipeline Data Metrics: ${filteredRuns.length} total, ${successful.length} successful, ${successRate.toFixed(2)}% success rate`
    );

    return {
      totalRuns: filteredRuns.length,
      successfulRuns: successful.length,
      failedRuns: failed.length,
      successRate: Math.round(successRate * 100) / 100,
      value: Math.round(averageDuration * 100) / 100,
      method,
      outliers: this.shouldExposeOutliers(filters?.cleaning)
        ? cleanedDurations.outliers
        : undefined,
    };
  }

  async getDeploymentFrequency(
    interval: 'day' | 'week' | 'month',
    filters?: PipelineFilters
  ): Promise<Array<{ period: string; count: number }>> {
    const frequency = await this.getDeploymentFrequencyWithAllIntervals(filters);
    const groupedByTarget = new Map<string, number>();

    for (const item of frequency) {
      let period = item.months;
      let count = item.monthly_counts;

      if (interval === 'day') {
        period = item.days;
        count = item.daily_counts;
      } else if (interval === 'week') {
        period = item.weeks;
        count = item.weekly_counts;
      }

      const targetKey = `${item.pipeline}||${item.job}||${period}`;
      groupedByTarget.set(targetKey, Math.max(groupedByTarget.get(targetKey) || 0, count));
    }

    const grouped = new Map<string, number>();
    for (const [key, count] of groupedByTarget.entries()) {
      const period = key.split('||')[2];
      grouped.set(period, (grouped.get(period) || 0) + count);
    }

    return Array.from(grouped.entries()).map(([period, count]) => ({ period, count }));
  }

  async getDeploymentFrequencyWithAllIntervals(
    filters?: PipelineFilters
  ): Promise<DeploymentFrequencyRow[]> {
    const targets = this.deploymentTargets;

    if (targets.length === 0) {
      this.logger.warn(
        'Deployment frequency requested without deployment_frequency_targets configured'
      );
      return [];
    }

    const baseRuns = filters ? this.filterRuns(filters) : this.runs;
    const targetCounts = new Map<
      string,
      {
        target: DeploymentFrequencyTarget;
        dailyCounts: Map<string, number>;
        weeklyCounts: Map<string, number>;
        monthlyCounts: Map<string, number>;
      }
    >();
    const allDays = new Set<string>();

    for (const target of targets) {
      const targetKey = `${target.pipeline}||${target.job}`;
      const counts = {
        target,
        dailyCounts: new Map<string, number>(),
        weeklyCounts: new Map<string, number>(),
        monthlyCounts: new Map<string, number>(),
      };

      const deployments = baseRuns.filter(
        (run) =>
          run.path === target.pipeline && run.status === 'completed' && run.conclusion === 'success'
      );

      const targetJobName = normalizeMatrixJobName(target.job);
      const jobsOnly = deployments.flatMap((run) =>
        (run.jobs || []).filter(
          (job) =>
            normalizeMatrixJobName(job.name) === targetJobName && job.conclusion === 'success'
        )
      );

      for (const job of jobsOnly) {
        const timestamp = job.completedAt || job.startedAt;
        if (!timestamp) {
          continue;
        }

        const date = new Date(timestamp);
        const day = this.getIntervalKey(date, 'day');
        const week = this.getIntervalKey(date, 'week');
        const month = this.getIntervalKey(date, 'month');

        counts.dailyCounts.set(day, (counts.dailyCounts.get(day) || 0) + 1);
        counts.weeklyCounts.set(week, (counts.weeklyCounts.get(week) || 0) + 1);
        counts.monthlyCounts.set(month, (counts.monthlyCounts.get(month) || 0) + 1);
        allDays.add(day);
      }

      targetCounts.set(targetKey, counts);
    }

    if (allDays.size === 0) {
      return [];
    }

    const sortedDays = Array.from(allDays.keys()).sort((a, b) => a.localeCompare(b));
    const firstDayStr = sortedDays[0];
    const lastDayStr = sortedDays[sortedDays.length - 1];

    const result: DeploymentFrequencyRow[] = [];
    const [startYear, startMonth, startDay] = firstDayStr.split('-').map(Number);
    const [endYear, endMonth, endDay] = lastDayStr.split('-').map(Number);

    const firstDate = new Date(Date.UTC(startYear, startMonth - 1, startDay, 12, 0, 0));
    const endDate = new Date(Date.UTC(endYear, endMonth - 1, endDay, 12, 0, 0));

    for (const counts of targetCounts.values()) {
      const currentDate = new Date(firstDate);

      while (currentDate <= endDate) {
        const currentDayStr = this.getIntervalKey(currentDate, 'day');
        const currentWeekStr = this.getIntervalKey(currentDate, 'week');
        const currentMonthStr = this.getIntervalKey(currentDate, 'month');

        result.push({
          pipeline: counts.target.pipeline,
          job: counts.target.job,
          days: currentDayStr,
          weeks: currentWeekStr,
          months: currentMonthStr,
          daily_counts: counts.dailyCounts.get(currentDayStr) || 0,
          weekly_counts: counts.weeklyCounts.get(currentWeekStr) || 0,
          monthly_counts: counts.monthlyCounts.get(currentMonthStr) || 0,
          commits: '',
          links: '',
        });

        currentDate.setUTCDate(currentDate.getUTCDate() + 1);
      }
    }

    return result;
  }

  async getJobMetrics(
    filters?: PipelineFilters,
    method: MetricMethod = 'average'
  ): Promise<JobMetrics[]> {
    const filteredRuns = this.filterRuns(filters);
    const jobMetricsMap = this.collectJobMetrics(filteredRuns, method);
    return Array.from(jobMetricsMap.values())
      .map((metrics) => this.computeJobDurationMetrics(filteredRuns, metrics, filters, method))
      .sort((a, b) => b.totalRuns - a.totalRuns);
  }

  private collectJobMetrics(runs: PipelineRun[], method: MetricMethod): Map<string, JobMetrics> {
    const jobMetricsMap = new Map<string, JobMetrics>();
    for (const run of runs) {
      const workflowName = run.path;
      const reruns = Math.max((run.runAttempt || 1) - 1, 0);
      for (const job of run.jobs || []) {
        const jobName = normalizeMatrixJobName(job.name);
        const key = `${workflowName || 'unknown'}::${jobName}`;
        let metrics = jobMetricsMap.get(key);
        if (!metrics) {
          metrics = this.createJobMetrics(jobName, workflowName, method);
          jobMetricsMap.set(key, metrics);
        }
        metrics.totalRuns += 1;
        metrics.rerunCount += reruns;
        this.countJobConclusion(metrics, job.conclusion);
      }
    }
    return jobMetricsMap;
  }

  private createJobMetrics(
    jobName: string,
    workflowName: string | undefined,
    method: MetricMethod
  ): JobMetrics {
    return {
      jobName,
      workflowName,
      totalRuns: 0,
      value: 0,
      method,
      successCount: 0,
      failureCount: 0,
      successRate: 0,
      failureRate: 0,
      rerunCount: 0,
      actionRequiredCount: 0,
      cancelledCount: 0,
      skippedCount: 0,
      timedOutCount: 0,
      unknownCount: 0,
    };
  }

  private countJobConclusion(metrics: JobMetrics, conclusion?: string): void {
    const field = conclusion ? JOB_CONCLUSION_FIELDS[conclusion] : undefined;
    if (field) {
      metrics[field] += 1;
      return;
    }
    metrics.unknownCount += 1;
  }

  private computeJobDurationMetrics(
    runs: PipelineRun[],
    metrics: JobMetrics,
    filters: PipelineFilters | undefined,
    method: MetricMethod
  ): JobMetrics {
    const durationSamples: Array<MetricSample<PipelineMetricOutlierItem>> = [];
    for (const run of runs) {
      if (run.path !== metrics.workflowName) {
        continue;
      }
      const job = (run.jobs || []).find((j) => normalizeMatrixJobName(j.name) === metrics.jobName);
      if (job && job.startedAt && job.completedAt) {
        durationSamples.push(this.toJobSample(run, job, this.calculateJobDuration(job)));
      }
    }
    const cleanedDurations = this.cleanPipelineSamples(durationSamples, filters?.cleaning);
    metrics.value =
      cleanedDurations.samples.length > 0
        ? Math.round(computeMetricSamples(cleanedDurations.samples, method) * 100) / 100
        : 0;
    metrics.outliers = this.shouldExposeOutliers(filters?.cleaning)
      ? cleanedDurations.outliers
      : undefined;
    metrics.successRate = Math.round((metrics.successCount / metrics.totalRuns) * 10000) / 100;
    metrics.failureRate = Math.round((metrics.failureCount / metrics.totalRuns) * 10000) / 100;
    return metrics;
  }

  async getJobRerunsByDay(
    filters?: PipelineFilters
  ): Promise<Array<{ day: string; rerun_count: number }>> {
    const filteredRuns = this.filterRuns(filters);

    const grouped = new Map<string, number>();

    for (const run of filteredRuns) {
      const runDate = run.completedAt || run.createdAt;
      if (!runDate) {
        continue;
      }

      const day = this.toDayKey(runDate);
      const runAttempt = run.runAttempt || 1;
      const reruns = Math.max(runAttempt - 1, 0);

      grouped.set(day, (grouped.get(day) || 0) + reruns);
    }

    return Array.from(grouped.entries())
      .map(([day, rerun_count]) => ({ day, rerun_count }))
      .sort((a, b) => a.day.localeCompare(b.day));
  }

  async getJobStepsTime(
    filters?: PipelineFilters,
    method: MetricMethod = 'average'
  ): Promise<
    Array<{
      name: string;
      value: number;
      method: MetricMethod;
      count: number;
      outliers?: PipelineMetricOutlier[];
    }>
  > {
    const filteredRuns = this.filterRuns(filters);

    const stepDurations = new Map<string, Array<MetricSample<PipelineMetricOutlierItem>>>();

    for (const run of filteredRuns) {
      for (const job of run.jobs || []) {
        for (const step of job.steps || []) {
          if (!step.name || !step.startedAt || !step.completedAt) continue;

          const started = new Date(step.startedAt).getTime();
          const completed = new Date(step.completedAt).getTime();
          const durationMinutes = (completed - started) / (1000 * 60);

          if (!stepDurations.has(step.name)) {
            stepDurations.set(step.name, []);
          }
          stepDurations
            .get(step.name)!
            .push(this.toStepSample(run, job, step.name, durationMinutes));
        }
      }
    }

    const result: Array<{
      name: string;
      value: number;
      method: MetricMethod;
      count: number;
      outliers?: PipelineMetricOutlier[];
    }> = [];

    for (const [name, samples] of stepDurations.entries()) {
      const cleaned = this.cleanPipelineSamples(samples, filters?.cleaning);
      const avg = computeMetricSamples(cleaned.samples, method);
      result.push({
        name,
        value: Math.round(avg * 100) / 100,
        method,
        count: cleaned.samples.length,
        outliers: this.shouldExposeOutliers(filters?.cleaning) ? cleaned.outliers : undefined,
      });
    }

    return result;
  }

  async getJobStepsTimeByDay(
    filters?: PipelineFilters,
    method: MetricMethod = 'average'
  ): Promise<
    Array<{
      day: string;
      steps: Array<{
        name: string;
        value: number;
        method: MetricMethod;
        outliers?: PipelineMetricOutlier[];
      }>;
    }>
  > {
    const filteredRuns = this.filterRuns(filters);

    const dayStepDurations = new Map<
      string,
      Map<string, Array<MetricSample<PipelineMetricOutlierItem>>>
    >();

    for (const run of filteredRuns) {
      const runDate = run.completedAt || run.createdAt;
      if (!runDate) continue;
      const day = this.toDayKey(runDate);

      for (const job of run.jobs || []) {
        for (const step of job.steps || []) {
          if (!step.name || !step.startedAt || !step.completedAt) continue;

          const started = new Date(step.startedAt).getTime();
          const completed = new Date(step.completedAt).getTime();
          const durationMinutes = (completed - started) / (1000 * 60);

          if (!dayStepDurations.has(day)) {
            dayStepDurations.set(day, new Map());
          }
          const stepMap = dayStepDurations.get(day)!;
          if (!stepMap.has(step.name)) {
            stepMap.set(step.name, []);
          }
          stepMap.get(step.name)!.push(this.toStepSample(run, job, step.name, durationMinutes));
        }
      }
    }

    const result: Array<{
      day: string;
      steps: Array<{
        name: string;
        value: number;
        method: MetricMethod;
        outliers?: PipelineMetricOutlier[];
      }>;
    }> = [];

    for (const [day, stepMap] of dayStepDurations.entries()) {
      const steps = [];
      for (const [name, samples] of stepMap.entries()) {
        const cleaned = this.cleanPipelineSamples(samples, filters?.cleaning);
        const avg = computeMetricSamples(cleaned.samples, method);
        steps.push({
          name,
          value: Math.round(avg * 100) / 100,
          method,
          outliers: this.shouldExposeOutliers(filters?.cleaning) ? cleaned.outliers : undefined,
        });
      }
      result.push({ day, steps });
    }

    return result.sort((a, b) => a.day.localeCompare(b.day));
  }

  private filterRuns(filters?: PipelineFilters): PipelineRun[] {
    if (!filters) {
      return this.runs;
    }

    const criteria: RunFilterCriteria = {
      start: filters.startDate ? this.toDateBoundaryTimestamp(filters.startDate, 'start') : 0,
      end: filters.endDate ? this.toDateBoundaryTimestamp(filters.endDate, 'end') : 0,
      cleaning: filters.cleaning,
      workflowPath: filters.workflowPath,
      selectedStatuses: this.parseCsvList(filters.status),
      selectedConclusions: this.parseCsvList(filters.conclusion),
      selectedBranches: this.parseCsvList(filters.targetBranch),
      selectedEvents: this.parseCsvList(filters.event),
    };

    let filteredRuns = this.runs.filter((run) => this.matchesRunFilters(run, criteria));

    if (filters.jobName || filters.jobConclusion) {
      const selectedJobNames = filters.jobName ? this.parseCsvList(filters.jobName) : [];
      const targetJobConclusion = filters.jobConclusion?.trim().toLowerCase();
      filteredRuns = filteredRuns.filter((run) =>
        this.runHasMatchingJob(run, selectedJobNames, targetJobConclusion)
      );
    }

    return filteredRuns;
  }

  private matchesRunFilters(run: PipelineRun, criteria: RunFilterCriteria): boolean {
    if (!this.matchesRunDateRange(run, criteria.start, criteria.end)) {
      return false;
    }
    if (!this.matchesRunWeekendMode(run, criteria.cleaning)) {
      return false;
    }
    if (criteria.workflowPath && run.path !== criteria.workflowPath) {
      return false;
    }
    if (!this.matchesSelectedValue((run.status || '').toLowerCase(), criteria.selectedStatuses)) {
      return false;
    }
    if (
      !this.matchesSelectedValue((run.conclusion || '').toLowerCase(), criteria.selectedConclusions)
    ) {
      return false;
    }
    if (!this.matchesSelectedValue(run.branch || '', criteria.selectedBranches)) {
      return false;
    }
    return this.matchesSelectedValue(run.event || '', criteria.selectedEvents);
  }

  private matchesRunDateRange(run: PipelineRun, start: number, end: number): boolean {
    if (!start && !end) {
      return true;
    }
    const runTimestamp = this.toTimestamp(this.getRunMetricDate(run));
    if (start && runTimestamp < start) {
      return false;
    }
    if (end && runTimestamp > end) {
      return false;
    }
    return true;
  }

  private matchesRunWeekendMode(run: PipelineRun, cleaning?: MetricCleaningOptions): boolean {
    if (!cleaning?.weekends) {
      return true;
    }
    return shouldIncludeTimestampForWeekendsMode(
      this.getRunMetricDate(run),
      cleaning.weekends,
      (dateString) => this.isWeekday(dateString)
    );
  }

  private matchesSelectedValue(value: string, selected: string[]): boolean {
    return selected.length === 0 || selected.includes(value);
  }

  private runHasMatchingJob(
    run: PipelineRun,
    selectedJobNames: string[],
    targetJobConclusion?: string
  ): boolean {
    return (run.jobs || []).some((job) => {
      if (selectedJobNames.length > 0 && !selectedJobNames.includes(job.name)) {
        return false;
      }
      if (targetJobConclusion && job.conclusion?.toLowerCase() !== targetJobConclusion) {
        return false;
      }
      return true;
    });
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

  private isWeekday(dateString?: string): boolean {
    if (!dateString) {
      return true;
    }

    const dateKey = this.tz.getDateKey(dateString);
    const [year, month, day] = dateKey.split('-').map(Number);
    const timezoneDay = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
    return timezoneDay >= 1 && timezoneDay <= 5;
  }

  private toDayKey(dateString: string): string {
    return this.tz.getDateKey(dateString);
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
      const dayBoundary =
        boundary === 'end'
          ? this.tz.getEndOfDayBoundary(value)
          : this.tz.getStartOfDayBoundary(value);
      return dayBoundary.getTime();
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

  private extractDurationSamples(
    runs: PipelineRun[]
  ): Array<MetricSample<PipelineMetricOutlierItem>> {
    const samples: Array<MetricSample<PipelineMetricOutlierItem>> = [];

    for (const run of runs) {
      const duration = this.getRunDurationMinutes(run);
      if (duration !== null) {
        samples.push(this.toRunSample(run, duration));
      }
    }

    return samples;
  }

  private calculateJobDuration(job: PipelineJob): number {
    const started = new Date(job.startedAt).getTime();
    const completed = new Date(job.completedAt!).getTime();
    return (completed - started) / (1000 * 60);
  }

  private toRunSample(run: PipelineRun, value: number): MetricSample<PipelineMetricOutlierItem> {
    return {
      value,
      timestamp: this.getRunMetricDate(run) || run.createdAt,
      item: {
        runId: String(run.id),
        workflowName: run.path,
      },
    };
  }

  private toJobSample(
    run: PipelineRun,
    job: PipelineJob,
    value: number
  ): MetricSample<PipelineMetricOutlierItem> {
    return {
      value,
      timestamp: job.completedAt || job.startedAt || this.getRunMetricDate(run) || run.createdAt,
      item: {
        runId: String(run.id),
        workflowName: run.path,
        jobName: job.name,
      },
    };
  }

  private toStepSample(
    run: PipelineRun,
    job: PipelineJob,
    stepName: string,
    value: number
  ): MetricSample<PipelineMetricOutlierItem> {
    return {
      value,
      timestamp: job.completedAt || job.startedAt || this.getRunMetricDate(run) || run.createdAt,
      item: {
        runId: String(run.id),
        workflowName: run.path,
        jobName: job.name,
        stepName,
      },
    };
  }

  private cleanPipelineSamples(
    samples: Array<MetricSample<PipelineMetricOutlierItem>>,
    options?: MetricCleaningOptions
  ): CleanedMetricSamples<PipelineMetricOutlierItem> {
    return cleanMetricSamples(samples, options);
  }

  private shouldExposeOutliers(options?: MetricCleaningOptions): boolean {
    return options?.outlierMode === 'flag' || options?.outlierMode === 'exclude';
  }

  private getIntervalKey(date: Date, interval: 'day' | 'week' | 'month'): string {
    if (interval === 'day') {
      return this.tz.getDateKey(date);
    } else if (interval === 'week') {
      return this.tz.getWeekKey(date);
    } else {
      return this.tz.getMonthKey(date);
    }
  }
}
