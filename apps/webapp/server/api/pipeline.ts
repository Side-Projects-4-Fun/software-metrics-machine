import { ApiParams, fetchAPI } from './client';
import type {
  FlakyTestDetectionReport,
  TestFailureRateDetectionReport,
  TestSuiteContinuityDetectionReport,
  TestSuiteDurationDetectionReport,
} from '@/lib/metrics/test-detectors';

type MetricOutlier = {
  value: number;
  timestamp: string;
  lowerBound: number;
  upperBound: number;
  item: Record<string, unknown>;
};

export const pipelineAPI = {
  byStatus: (params?: ApiParams) =>
    fetchAPI<Array<{ status: string; count: number }>>('/pipelines/by-status', params),

  jobsByStatus: (params?: ApiParams) =>
    fetchAPI<Array<{ Status: string; Count: number }>>('/pipelines/jobs-by-status', params),

  jobsSummary: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        workflow_name?: string;
        job_name: string;
        total_runs: number;
        value: number;
        value_formatted: string;
        method: string;
        success_count: number;
        failure_count: number;
        success_rate: number;
        failure_rate: number;
        rerun_count: number;
        outliers?: MetricOutlier[];
      }>
    >('/pipelines/jobs-summary', params),

  jobsRerunsByDay: (params?: ApiParams) =>
    fetchAPI<Array<{ day: string; rerun_count: number }>>('/pipelines/jobs-reruns-by-day', params),

  summary: (params?: ApiParams) =>
    fetchAPI<{
      total_runs: number;
      first_run: { createdAt?: string; created_at?: string } | string | null;
      last_run: { createdAt?: string; created_at?: string } | string | null;
      in_progress: number;
      queued: number;
      successful_runs?: number;
      failed_runs?: number;
      cancelled_runs?: number;
      skipped_runs?: number;
      timed_out_runs?: number;
      success_rate?: number;
      value?: number;
      value_formatted?: string;
      method?: string;
    }>('/pipelines/summary', params),

  runsDuration: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        workflow: string;
        aggregation?: 'avg' | 'min' | 'max';
        duration?: number;
        duration_formatted?: string;
        value?: number;
        value_formatted?: string;
        method?: string;
        min_duration?: number;
        min_duration_formatted?: string;
        max_duration?: number;
        max_duration_formatted?: string;
        total_runs: number;
        outliers?: MetricOutlier[];
      }>
    >('/pipelines/runs-duration', params),

  jobsDurationByWorkflow: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        workflow: string;
        jobs: Record<string, number>;
        jobs_formatted: Record<string, string>;
      }>
    >('/pipelines/jobs-duration-by-workflow', params),

  deploymentFrequency: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        pipeline: string;
        job: string;
        days: string;
        weeks: string;
        months: string;
        daily_counts: number;
        weekly_counts: number;
        monthly_counts: number;
        commits: string;
        links: string;
      }>
    >('/dora/deployment-frequency', params),

  runsBy: (params?: ApiParams) =>
    fetchAPI<Array<{ period: string; workflow: string; runs: number }>>(
      '/pipelines/runs-by',
      params
    ),

  jobsTimeExecution: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        job_name: string;
        value: number;
        value_formatted: string;
        method: string;
        count: number;
        outliers?: MetricOutlier[];
      }>
    >('/pipelines/jobs-time-execution', params),

  jobsTimeExecutionByDay: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        day: string;
        value: number;
        value_formatted: string;
        method: string;
        count: number;
        outliers?: MetricOutlier[];
      }>
    >('/pipelines/jobs-time-execution-by-day', params),

  jobStepsTime: (params?: ApiParams) =>
    fetchAPI<{
      result: Array<{
        name: string;
        value: number;
        value_formatted: string;
        method: string;
        count: number;
        outliers?: MetricOutlier[];
      }>;
      total_minutes: number;
      total_minutes_formatted: string;
    }>('/pipelines/jobs-steps-time', params),

  jobStepsTimeByDay: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        day: string;
        steps: Array<{
          name: string;
          value: number;
          value_formatted: string;
          method: string;
          outliers?: MetricOutlier[];
        }>;
      }>
    >('/pipelines/jobs-steps-time-by-day', params),

  dashboard: (params?: ApiParams) =>
    fetchAPI<{
      summary: {
        total_runs: number;
        in_progress: number;
        queued: number;
      };
      jobs_by_status: Array<{ Status: string; Count: number }>;
      runs_duration: Array<{
        workflow: string;
        value: number;
        value_formatted: string;
        method: string;
        min_duration: number;
        min_duration_formatted: string;
        max_duration: number;
        max_duration_formatted: string;
        total_runs: number;
        outliers?: MetricOutlier[];
      }>;
      runs_by: Array<{ period: string; workflow: string; runs: number }>;
      jobs_time: Array<{
        job_name: string;
        workflow_name?: string;
        value: number;
        value_formatted: string;
        method: string;
        count: number;
        outliers?: MetricOutlier[];
      }>;
      jobs_time_by_day: Array<{
        day: string;
        value: number;
        value_formatted: string;
        method: string;
        count: number;
        outliers?: MetricOutlier[];
      }>;
      jobs_duration_by_workflow: Array<{
        workflow: string;
        jobs: Record<string, number>;
        jobs_formatted: Record<string, string>;
      }>;
      jobs_summary: Array<{
        workflow_name?: string;
        job_name: string;
        total_runs: number;
        value: number;
        value_formatted: string;
        method: string;
        success_count: number;
        failure_count: number;
        success_rate: number;
        failure_rate: number;
        rerun_count: number;
        outliers?: MetricOutlier[];
      }>;
      jobs_reruns_by_day: Array<{ day: string; rerun_count: number }>;
      job_steps_time: Array<{
        name: string;
        value: number;
        value_formatted: string;
        method: string;
        count: number;
        outliers?: MetricOutlier[];
      }>;
      job_steps_time_total_minutes: number;
      job_steps_time_total_minutes_formatted: string;
      job_steps_time_by_day: Array<{
        day: string;
        steps: Array<{
          name: string;
          value: number;
          value_formatted: string;
          method: string;
          outliers?: MetricOutlier[];
        }>;
      }>;
    }>('/pipelines/dashboard', params),

  evaluate: (params?: ApiParams) =>
    fetchAPI<{
      generatedAt: string;
      signals: Array<{
        id: string;
        title: string;
        description: string;
        severity: 'critical' | 'warning' | 'good';
        category: 'duration' | 'stability' | 'throughput';
        metrics: Array<{ label: string; value: string }>;
      }>;
      summary: {
        totalRuns: number;
        durationMinutes: number;
        durationMinutes_formatted: string;
        method: string;
        successRate: number;
        failureRate: number;
        totalReruns: number;
        bottleneckJob?: string;
        bottleneckJobSharePercent?: number;
        slowestWorkflow?: string;
      };
    }>('/pipelines/evaluate', params),

  detectFlakyTests: (params?: ApiParams) =>
    fetchAPI<FlakyTestDetectionReport>('/pipelines/detect', {
      detector: 'flaky-tests',
      ...params,
    }),

  detectTestFailureRate: (params?: ApiParams) =>
    fetchAPI<TestFailureRateDetectionReport>('/pipelines/detect', {
      detector: 'test-failure-rate',
      ...params,
    }),

  detectTestSuiteDuration: (params?: ApiParams) =>
    fetchAPI<TestSuiteDurationDetectionReport>('/pipelines/detect', {
      detector: 'test-suite-duration',
      ...params,
    }),

  detectTestSuiteContinuity: (params?: ApiParams) =>
    fetchAPI<TestSuiteContinuityDetectionReport>('/pipelines/detect', {
      detector: 'test-suite-continuity',
      ...params,
    }),

  getFilterOptions: (params?: ApiParams) =>
    fetchAPI<{
      workflows: Array<{ name: string; path: string }>;
      statuses: string[];
      conclusions: string[];
      branches: string[];
      events: string[];
      jobs: Array<{ name: string; id?: string }>;
    }>('/pipelines/filter-options', params),

  getJobs: (params?: ApiParams) =>
    fetchAPI<Array<{ name: string; id?: string }>>('/pipelines/jobs', params),
};
