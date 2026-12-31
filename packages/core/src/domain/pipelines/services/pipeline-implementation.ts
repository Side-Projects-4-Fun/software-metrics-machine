import type { Logger } from '@smmachine/utils';
import type { PipelinesRepository } from '../repositories';
import type { DeploymentFrequencyTarget } from '../service';
import { PipelinesDataService } from './pipelines-data-service';
import type { TimeZoneProvider } from '../../../infrastructure';
import type { MetricCleaningOptions, MetricMethod, MetricSample } from '../../metric-samples';
import {
  parseMetricCleaningOptions,
  cleanMetricSamples,
  computeMetricSamples,
} from '../../metric-samples';
import type {
  PipelineRun,
  PipelineMetricOutlierItem,
  PipelineMetricOutlier,
  PipelineFilters,
  PipelineDashboard,
  PipelineLeadTimeResult,
} from '../pipeline-types';
import { normalizeMatrixJobName } from '../matrix-job-name';

interface JobSummaryMetrics {
  workflowName?: string;
  jobName: string;
  totalRuns: number;
  successCount: number;
  failureCount: number;
  cancelledCount: number;
  timedOutCount: number;
  actionRequiredCount: number;
  skippedCount: number;
  unknownCount: number;
  rerunCount: number;
}

type JobConclusionField =
  | 'successCount'
  | 'failureCount'
  | 'cancelledCount'
  | 'timedOutCount'
  | 'actionRequiredCount'
  | 'skippedCount';

const CONCLUSION_FIELDS: Record<string, JobConclusionField> = {
  success: 'successCount',
  failure: 'failureCount',
  cancelled: 'cancelledCount',
  timed_out: 'timedOutCount',
  action_required: 'actionRequiredCount',
  skipped: 'skippedCount',
};

export class PipelineImplementation {
  private pipelinesDataService!: PipelinesDataService;

  constructor(
    private readonly pipelinesRepo: PipelinesRepository,
    private readonly deploymentTargets: DeploymentFrequencyTarget[],
    private readonly logger: Logger,
    private readonly timeZoneProvider: TimeZoneProvider
  ) {}

  async dashboard(filters: PipelineFilters): Promise<PipelineDashboard> {
    const runs = await this.loadRunsWithFilters(filters, true);
    this.pipelinesDataService = new PipelinesDataService(
      runs,
      this.deploymentTargets,
      this.logger,
      this.timeZoneProvider
    );

    const cleaning = filters.cleaning || parseMetricCleaningOptions({});
    const method: MetricMethod = filters.method || 'average';

    return {
      summary: this.computeSummary(runs, cleaning, method),
      jobs_by_status: this.computeJobsByStatus(runs),
      runs_duration: this.computeRunsDuration(runs, cleaning, method),
      runs_by: this.computeRunsByDay(runs),
      jobs_time: this.computeJobsTime(runs, cleaning, method),
      jobs_time_by_day: this.computeJobsTimeByDay(runs, cleaning, method),
      jobs_duration_by_workflow: this.computeJobsDurationByWorkflow(runs),
      jobs_summary: this.computeJobsSummary(runs, cleaning, method),
      jobs_reruns_by_day: this.computeJobsRerunsByDay(runs),
      job_steps_time: this.computeJobStepsTime(runs, cleaning, method),
      job_steps_time_by_day: this.computeJobStepsTimeByDay(runs, cleaning, method),
    };
  }

  async getLeadTime(filters: PipelineFilters): Promise<PipelineLeadTimeResult[]> {
    const cleaning = filters.cleaning || parseMetricCleaningOptions({});
    const method: MetricMethod = filters.method || 'average';

    const targets = this.resolveLeadTimeTargets(filters);
    const results: PipelineLeadTimeResult[] = [];

    for (const target of targets) {
      const runs = await this.pipelinesRepo.loadPipelines({
        includeJobs: true,
        startDate: filters.startDate,
        endDate: filters.endDate,
        weekends: filters.cleaning?.weekends,
        workflowPath: target.pipeline,
        jobName: target.job,
        jobConclusion: 'success',
        conclusion: 'success',
        status: 'completed',
        targetBranch: filters.targetBranch,
        event: filters.event,
        rawFilters: filters.rawFilters,
      });

      const samples: Array<MetricSample<PipelineMetricOutlierItem>> = [];
      for (const run of runs) {
        if (!run.commitTimestamp) {
          continue;
        }
        const commitTimestamp = new Date(run.commitTimestamp).getTime();
        for (const job of run.jobs || []) {
          const completedTimestamp = new Date(job.completedAt || job.startedAt || '').getTime();
          if (!Number.isFinite(completedTimestamp) || completedTimestamp <= 0) {
            continue;
          }
          const minutes = (completedTimestamp - commitTimestamp) / (1000 * 60);
          if (minutes < 0) {
            continue;
          }
          samples.push({
            value: minutes,
            timestamp: job.completedAt || job.startedAt || run.createdAt,
            item: { runId: String(run.id), workflowName: run.path, jobName: job.name },
          });
        }
      }

      const cleaned = cleanMetricSamples(samples, cleaning);
      const value =
        cleaned.samples.length > 0
          ? Math.round(computeMetricSamples(cleaned.samples, method) * 100) / 100
          : 0;

      results.push({
        pipeline: target.pipeline,
        job: target.job,
        value,
        method,
        count: cleaned.samples.length,
        outliers:
          cleaning.outlierMode === 'flag' || cleaning.outlierMode === 'exclude'
            ? (cleaned.outliers as PipelineMetricOutlier[])
            : undefined,
      });
    }

    return results;
  }

  private resolveLeadTimeTargets(filters: PipelineFilters): DeploymentFrequencyTarget[] {
    if (filters.workflowPath && filters.jobName) {
      return [{ pipeline: filters.workflowPath, job: filters.jobName }];
    }
    return this.deploymentTargets;
  }

  private pickRunSummaryFields(run: PipelineRun): {
    path?: string;
    createdAt?: string;
    completedAt?: string;
    startedAt?: string;
    status?: string;
    conclusion?: string;
    branch?: string;
    event?: string;
  } {
    return {
      path: run.path,
      createdAt: run.createdAt,
      completedAt: run.completedAt,
      startedAt: run.startedAt,
      status: run.status,
      conclusion: run.conclusion,
      branch: run.branch,
      event: run.event,
    };
  }

  private computeSummary(
    runs: PipelineRun[],
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['summary'] {
    const successful = runs.filter((run) => run.conclusion === 'success').length;
    const failed = runs.filter((run) => run.conclusion === 'failure').length;
    const cancelled = runs.filter((run) => run.conclusion === 'cancelled').length;
    const skipped = runs.filter((run) => run.conclusion === 'skipped').length;
    const timedOut = runs.filter((run) => run.conclusion === 'timed_out').length;
    const completed = runs.filter((run) => run.conclusion).length;
    const successRate = completed > 0 ? (successful / completed) * 100 : 0;

    const durationSamples: Array<MetricSample<PipelineMetricOutlierItem>> = [];
    for (const run of runs) {
      const duration = this.pipelinesDataService.getRunDurationMinutes(run);
      if (duration !== null) {
        durationSamples.push({
          value: duration,
          timestamp: this.pipelinesDataService.getRunMetricDate(run) || run.createdAt,
          item: { runId: String(run.id), workflowName: run.path },
        });
      }
    }
    const cleaned = cleanMetricSamples(durationSamples, cleaning);
    const avgDuration = computeMetricSamples(cleaned.samples, method);

    return {
      total_runs: runs.length,
      first_run: runs.length > 0 ? this.pickRunSummaryFields(runs[0]) : null,
      last_run: runs.length > 0 ? this.pickRunSummaryFields(runs[runs.length - 1]) : null,
      in_progress: runs.filter((run) => run.status.toLowerCase() === 'in_progress').length,
      queued: runs.filter((run) => run.status.toLowerCase() === 'queued').length,
      successful_runs: successful,
      failed_runs: failed,
      cancelled_runs: cancelled,
      skipped_runs: skipped,
      timed_out_runs: timedOut,
      success_rate: Math.round(successRate * 100) / 100,
      value: Math.round(avgDuration * 100) / 100,
      method,
    };
  }

  private computeJobsByStatus(runs: PipelineRun[]): PipelineDashboard['jobs_by_status'] {
    const grouped = new Map<string, number>();

    for (const run of runs) {
      const jobs = run.jobs || [];
      for (const job of jobs) {
        const key = job.conclusion || job.status || 'unknown';
        grouped.set(key, (grouped.get(key) || 0) + 1);
      }
    }

    return Array.from(grouped.entries())
      .map(([state, count]) => ({ Status: state, Count: count }))
      .sort((a, b) => b.Count - a.Count);
  }

  private computeRunsDuration(
    runs: PipelineRun[],
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['runs_duration'] {
    const grouped = new Map<string, Array<MetricSample<PipelineMetricOutlierItem>>>();

    for (const run of runs) {
      const duration = this.pipelinesDataService.getRunDurationMinutes(run);
      if (duration === null) continue;
      const workflow = run.path || 'unknown';
      const existing = grouped.get(workflow) || [];
      existing.push({
        value: duration,
        timestamp: this.pipelinesDataService.getRunMetricDate(run) || run.createdAt,
        item: { runId: String(run.id), workflowName: workflow },
      });
      grouped.set(workflow, existing);
    }

    return Array.from(grouped.entries())
      .map(([workflow, samples]) => {
        const cleaned = cleanMetricSamples(samples, cleaning);
        const durations = cleaned.samples.map((sample) => sample.value);
        const n = cleaned.samples.length;
        const avgDuration = computeMetricSamples(cleaned.samples, method);
        const minDuration = n > 0 ? Math.min(...durations) : 0;
        const maxDuration = n > 0 ? Math.max(...durations) : 0;
        const outliers =
          cleaning.outlierMode === 'flag' || cleaning.outlierMode === 'exclude'
            ? (cleaned.outliers as PipelineMetricOutlier[])
            : undefined;

        return {
          workflow,
          value: avgDuration,
          method,
          min_duration: minDuration,
          max_duration: maxDuration,
          total_runs: n,
          outliers,
        };
      })
      .sort((a, b) => b.total_runs - a.total_runs);
  }

  private computeRunsByDay(runs: PipelineRun[]): PipelineDashboard['runs_by'] {
    const grouped = new Map<string, number>();

    for (const run of runs) {
      const keyDate = this.pipelinesDataService.getRunMetricDate(run);
      if (!keyDate) continue;
      const period = this.pipelinesDataService.getPeriodKey(keyDate, 'day');
      const workflow = run.path || 'unknown';
      const key = `${period}||${workflow}`;
      grouped.set(key, (grouped.get(key) || 0) + 1);
    }

    return Array.from(grouped.entries())
      .map(([key, count]) => {
        const [period, workflow] = key.split('||');
        return { period, workflow, runs: count };
      })
      .sort((a, b) => a.period.localeCompare(b.period));
  }

  private computeJobsTime(
    runs: PipelineRun[],
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['jobs_time'] {
    const grouped = new Map<
      string,
      { workflowName?: string; samples: Array<MetricSample<PipelineMetricOutlierItem>> }
    >();

    for (const run of runs) {
      const jobs = run.jobs || [];
      for (const job of jobs) {
        const name = normalizeMatrixJobName(job.name);
        if (!name) continue;
        const duration = this.pipelinesDataService.getDurationMinutes(
          job.startedAt,
          job.completedAt
        );
        if (duration === null) continue;

        const existing = grouped.get(name) || { workflowName: run.path, samples: [] };
        existing.samples.push({
          value: duration,
          timestamp:
            job.completedAt ||
            job.startedAt ||
            this.pipelinesDataService.getRunMetricDate(run) ||
            '',
          item: {
            runId: String(run.id),
            workflowName: run.path,
            jobName: name,
          },
        });
        grouped.set(name, existing);
      }
    }

    return Array.from(grouped.entries())
      .map(([jobNameValue, data]) => {
        const cleaned = cleanMetricSamples(data.samples, cleaning);
        return {
          job_name: jobNameValue,
          workflow_name: data.workflowName,
          value: computeMetricSamples(cleaned.samples, method),
          method,
          count: cleaned.samples.length,
          outliers:
            cleaning.outlierMode === 'flag' || cleaning.outlierMode === 'exclude'
              ? (cleaned.outliers as PipelineMetricOutlier[])
              : undefined,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);
  }

  private computeJobsTimeByDay(
    runs: PipelineRun[],
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['jobs_time_by_day'] {
    const grouped = new Map<string, Array<MetricSample<PipelineMetricOutlierItem>>>();

    for (const run of runs) {
      const jobs = run.jobs || [];
      const runDate = this.pipelinesDataService.getRunMetricDate(run);
      if (!runDate) continue;
      const day = this.pipelinesDataService.getPeriodKey(runDate, 'day');

      for (const job of jobs) {
        const name = normalizeMatrixJobName(job.name);
        if (!name) continue;
        const duration = this.pipelinesDataService.getDurationMinutes(
          job.startedAt,
          job.completedAt
        );
        if (duration === null) continue;

        if (!grouped.has(day)) {
          grouped.set(day, []);
        }
        grouped.get(day)!.push({
          value: duration,
          timestamp: job.completedAt || job.startedAt || runDate,
          item: {
            runId: String(run.id),
            workflowName: run.path,
            jobName: name,
          },
        });
      }
    }

    return Array.from(grouped.entries())
      .map(([day, samples]) => {
        const cleaned = cleanMetricSamples(samples, cleaning);
        return {
          day,
          value: computeMetricSamples(cleaned.samples, method),
          method,
          count: cleaned.samples.length,
          outliers:
            cleaning.outlierMode === 'flag' || cleaning.outlierMode === 'exclude'
              ? (cleaned.outliers as PipelineMetricOutlier[])
              : undefined,
        };
      })
      .sort((a, b) => a.day.localeCompare(b.day));
  }

  private computeJobsDurationByWorkflow(
    runs: PipelineRun[]
  ): PipelineDashboard['jobs_duration_by_workflow'] {
    const grouped = new Map<string, Map<string, number[]>>();

    for (const run of runs) {
      const workflow = run.path || 'unknown';
      const jobs = run.jobs || [];
      for (const job of jobs) {
        const name = normalizeMatrixJobName(job.name);
        if (!name) continue;
        const duration = this.pipelinesDataService.getDurationMinutes(
          job.startedAt,
          job.completedAt
        );
        if (duration === null) continue;
        if (!grouped.has(workflow)) grouped.set(workflow, new Map());
        const jobMap = grouped.get(workflow)!;
        const existing = jobMap.get(name) || [];
        existing.push(duration);
        jobMap.set(name, existing);
      }
    }

    return Array.from(grouped.entries())
      .map(([workflow, jobMap]) => {
        const jobs: Record<string, number> = {};
        for (const [name, durations] of jobMap.entries()) {
          jobs[name] = durations.reduce((a, b) => a + b, 0) / durations.length;
        }
        return { workflow, jobs };
      })
      .sort((a, b) => a.workflow.localeCompare(b.workflow));
  }

  private computeJobsSummary(
    runs: PipelineRun[],
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['jobs_summary'] {
    const jobMetricsMap = this.collectJobMetrics(runs);
    return Array.from(jobMetricsMap.values())
      .map((metrics) => this.buildJobSummaryEntry(runs, metrics, cleaning, method))
      .sort((a, b) => b.total_runs - a.total_runs);
  }

  private collectJobMetrics(runs: PipelineRun[]): Map<string, JobSummaryMetrics> {
    const jobMetricsMap = new Map<string, JobSummaryMetrics>();

    for (const run of runs) {
      const workflowName = run.path;
      const reruns = Math.max((run.runAttempt || 1) - 1, 0);
      const runJobKeys = new Set<string>();

      for (const job of run.jobs || []) {
        const jobName = normalizeMatrixJobName(job.name);
        const key = `${workflowName || 'unknown'}::${jobName}`;
        let metrics = jobMetricsMap.get(key);
        if (!metrics) {
          metrics = this.createJobMetrics(workflowName, jobName);
          jobMetricsMap.set(key, metrics);
        }

        metrics.totalRuns += 1;
        if (!runJobKeys.has(key)) {
          metrics.rerunCount += reruns;
          runJobKeys.add(key);
        }
        this.countJobConclusion(metrics, job.conclusion);
      }
    }

    return jobMetricsMap;
  }

  private createJobMetrics(workflowName: string | undefined, jobName: string): JobSummaryMetrics {
    return {
      workflowName,
      jobName,
      totalRuns: 0,
      successCount: 0,
      failureCount: 0,
      cancelledCount: 0,
      timedOutCount: 0,
      actionRequiredCount: 0,
      skippedCount: 0,
      unknownCount: 0,
      rerunCount: 0,
    };
  }

  private countJobConclusion(metrics: JobSummaryMetrics, conclusion?: string): void {
    const field = conclusion ? CONCLUSION_FIELDS[conclusion] : undefined;
    if (field) {
      metrics[field] += 1;
      return;
    }
    metrics.unknownCount += 1;
  }

  private buildJobSummaryEntry(
    runs: PipelineRun[],
    metrics: JobSummaryMetrics,
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['jobs_summary'][number] {
    const durationSamples = this.buildJobDurationSamples(runs, metrics);
    const cleaned = cleanMetricSamples(durationSamples, cleaning);
    const avgDuration =
      cleaned.samples.length > 0
        ? Math.round(computeMetricSamples(cleaned.samples, method) * 100) / 100
        : 0;
    const outliers =
      cleaning.outlierMode === 'flag' || cleaning.outlierMode === 'exclude'
        ? (cleaned.outliers as PipelineMetricOutlier[])
        : undefined;

    return {
      workflow_name: metrics.workflowName,
      job_name: metrics.jobName,
      total_runs: metrics.totalRuns,
      value: avgDuration,
      method,
      success_count: metrics.successCount,
      failure_count: metrics.failureCount,
      success_rate: this.percent(metrics.successCount, metrics.totalRuns),
      failure_rate: this.percent(metrics.failureCount, metrics.totalRuns),
      rerun_count: metrics.rerunCount,
      outliers,
    };
  }

  private buildJobDurationSamples(
    runs: PipelineRun[],
    metrics: JobSummaryMetrics
  ): Array<MetricSample<PipelineMetricOutlierItem>> {
    const durationSamples: Array<MetricSample<PipelineMetricOutlierItem>> = [];
    for (const run of runs) {
      if (run.path !== metrics.workflowName) continue;
      const job = (run.jobs || []).find((j) => normalizeMatrixJobName(j.name) === metrics.jobName);
      if (!job || !job.startedAt || !job.completedAt) continue;
      const started = new Date(job.startedAt).getTime();
      const completed = new Date(job.completedAt).getTime();
      durationSamples.push({
        value: (completed - started) / (1000 * 60),
        timestamp:
          job.completedAt || job.startedAt || this.pipelinesDataService.getRunMetricDate(run) || '',
        item: {
          runId: String(run.id),
          workflowName: run.path,
          jobName: job.name,
        },
      });
    }
    return durationSamples;
  }

  private percent(part: number, total: number): number {
    return total > 0 ? Math.round((part / total) * 10000) / 100 : 0;
  }

  private computeJobsRerunsByDay(runs: PipelineRun[]): PipelineDashboard['jobs_reruns_by_day'] {
    const grouped = new Map<string, number>();

    for (const run of runs) {
      const runDate = run.completedAt || run.createdAt;
      if (!runDate) continue;
      const day = this.pipelinesDataService.getPeriodKey(runDate, 'day');
      const runAttempt = run.runAttempt || 1;
      const reruns = Math.max(runAttempt - 1, 0);
      grouped.set(day, (grouped.get(day) || 0) + reruns);
    }

    return Array.from(grouped.entries())
      .map(([day, rerun_count]) => ({ day, rerun_count }))
      .sort((a, b) => a.day.localeCompare(b.day));
  }

  private computeJobStepsTime(
    runs: PipelineRun[],
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['job_steps_time'] {
    const stepDurations = new Map<string, Array<MetricSample<PipelineMetricOutlierItem>>>();

    for (const run of runs) {
      for (const job of run.jobs || []) {
        for (const step of job.steps || []) {
          if (!step.name || !step.startedAt || !step.completedAt) continue;

          const started = new Date(step.startedAt).getTime();
          const completed = new Date(step.completedAt).getTime();
          const durationMinutes = (completed - started) / (1000 * 60);

          if (!stepDurations.has(step.name)) {
            stepDurations.set(step.name, []);
          }
          stepDurations.get(step.name)!.push({
            value: durationMinutes,
            timestamp:
              job.completedAt ||
              job.startedAt ||
              this.pipelinesDataService.getRunMetricDate(run) ||
              '',
            item: {
              runId: String(run.id),
              workflowName: run.path,
              jobName: job.name,
              stepName: step.name,
            },
          });
        }
      }
    }

    const result: PipelineDashboard['job_steps_time'] = [];

    for (const [name, samples] of stepDurations.entries()) {
      const cleaned = cleanMetricSamples(samples, cleaning);
      const avg = computeMetricSamples(cleaned.samples, method);
      result.push({
        name,
        value: Math.round(avg * 100) / 100,
        method,
        count: cleaned.samples.length,
        outliers:
          cleaning.outlierMode === 'flag' || cleaning.outlierMode === 'exclude'
            ? (cleaned.outliers as PipelineMetricOutlier[])
            : undefined,
      });
    }

    return result;
  }

  private computeJobStepsTimeByDay(
    runs: PipelineRun[],
    cleaning: MetricCleaningOptions,
    method: MetricMethod
  ): PipelineDashboard['job_steps_time_by_day'] {
    const dayStepDurations = new Map<
      string,
      Map<string, Array<MetricSample<PipelineMetricOutlierItem>>>
    >();

    for (const run of runs) {
      const runDate = run.completedAt || run.createdAt;
      if (!runDate) continue;
      const day = this.pipelinesDataService.getPeriodKey(runDate, 'day');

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
          stepMap.get(step.name)!.push({
            value: durationMinutes,
            timestamp:
              job.completedAt ||
              job.startedAt ||
              this.pipelinesDataService.getRunMetricDate(run) ||
              '',
            item: {
              runId: String(run.id),
              workflowName: run.path,
              jobName: job.name,
              stepName: step.name,
            },
          });
        }
      }
    }

    const result: PipelineDashboard['job_steps_time_by_day'] = [];

    for (const [day, stepMap] of dayStepDurations.entries()) {
      const steps = [];
      for (const [name, samples] of stepMap.entries()) {
        const cleaned = cleanMetricSamples(samples, cleaning);
        const avg = computeMetricSamples(cleaned.samples, method);
        steps.push({
          name,
          value: Math.round(avg * 100) / 100,
          method,
          outliers:
            cleaning.outlierMode === 'flag' || cleaning.outlierMode === 'exclude'
              ? (cleaned.outliers as PipelineMetricOutlier[])
              : undefined,
        });
      }
      result.push({ day, steps });
    }

    return result.sort((a, b) => a.day.localeCompare(b.day));
  }

  private async loadRunsWithFilters(
    filters: PipelineFilters,
    includeJobs: boolean
  ): Promise<PipelineRun[]> {
    return this.pipelinesRepo.loadPipelines({
      includeJobs,
      startDate: filters.startDate,
      endDate: filters.endDate,
      weekends: filters.cleaning?.weekends,
      workflowPath: filters.workflowPath,
      status: filters.status,
      conclusion: filters.conclusion,
      targetBranch: filters.targetBranch,
      event: filters.event,
      jobName: filters.jobName,
      jobConclusion: filters.jobConclusion,
    });
  }
}
