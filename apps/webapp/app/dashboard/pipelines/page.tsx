import { pipelineAPI } from '@/server/api';
import { buildPipelineApiParams } from '@/server/utils/apiParams';
import type {
  JobByStatusData,
  RunsDurationData,
  RunsByDayData,
  JobsTimeData,
  JobsTimeByDayData,
  JobsDurationByWorkflowItem,
  JobSummaryData,
  JobRerunsByDayData,
  JobStepsTimeData,
  JobStepsTimeByDayData,
} from '@/components/charts/pipeline/types';
import { defaultFilters, parseDashboardFilters } from '@/components/filters/DashboardFilters';
import PipelineRunsDurationCard from '@/components/charts/pipeline/PipelineRunsDurationCard';
import JobsTimeCard from '@/components/charts/pipeline/JobsTimeCard';
import JobsByStatusCard from '@/components/charts/pipeline/JobsByStatusCard';
import JobsRerunCard from '@/components/charts/pipeline/JobsRerunCard';
import JobStepsAnalysis from '@/components/charts/pipeline/JobStepsAnalysis';
import OutliersCard, { MetricOutlierRow } from '@/components/charts/OutliersCard';
import PipelineEvaluationCard from '@/components/charts/pipeline/PipelineEvaluationCard';
import FlakyTestsCard from '@/components/charts/pipeline/FlakyTestsCard';
import TestFailureRateCard from '@/components/charts/pipeline/TestFailureRateCard';
import TestSuiteDurationCard from '@/components/charts/pipeline/TestSuiteDurationCard';
import TestSuiteContinuityCard from '@/components/charts/pipeline/TestSuiteContinuityCard';
import type {
  FlakyTestDetectionReport,
  TestFailureRateDetectionReport,
  TestSuiteContinuityDetectionReport,
  TestSuiteDurationDetectionReport,
} from '@/lib/metrics/test-detectors';
import { toOutlierRows } from '@/components/charts/outliers-utils';

interface EvaluationData {
  generatedAt: string;
  signals: Array<{
    id: string;
    title: string;
    description: string;
    severity: 'critical' | 'warning' | 'good';
    category: string;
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
}

export default async function PipelinesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseDashboardFilters((await searchParams) ?? {}, defaultFilters);
  let jobsByStatus: JobByStatusData[] = [];
  let runsDurationByAggregation: Record<'avg' | 'min' | 'max', RunsDurationData[]> = {
    avg: [],
    min: [],
    max: [],
  };
  let runsByDay: RunsByDayData[] = [];
  let jobsAvgTime: JobsTimeData[] = [];
  let jobsAvgTimeByDay: JobsTimeByDayData[] = [];
  let jobsDurationByWorkflow: JobsDurationByWorkflowItem[] = [];
  let jobsSummary: JobSummaryData[] = [];
  let jobsRerunsByDay: JobRerunsByDayData[] = [];
  let jobStepsTime: JobStepsTimeData[] = [];
  let jobStepsTimeByDay: JobStepsTimeByDayData[] = [];
  let jobStepsTotalTimeFormatted = '';
  let outliers: MetricOutlierRow[] = [];
  let evaluation: EvaluationData | null = null;
  let flakyDetection: FlakyTestDetectionReport | null = null;
  let testFailureRate: TestFailureRateDetectionReport | null = null;
  let testSuiteDuration: TestSuiteDurationDetectionReport | null = null;
  let testSuiteContinuity: TestSuiteContinuityDetectionReport | null = null;
  let detailViewError: string | null = null;

  const isSingleJobSelected = filters.jobSelector && filters.jobSelector.length === 1;

  const apiParams = buildPipelineApiParams(filters);

  try {
    const [
      dashboardData,
      evalData,
      flakyData,
      failureRateData,
      suiteDurationData,
      suiteContinuityData,
    ] = await Promise.all([
      pipelineAPI.dashboard(apiParams),
      pipelineAPI.evaluate(apiParams),
      pipelineAPI.detectFlakyTests(apiParams).catch(() => null),
      pipelineAPI.detectTestFailureRate(apiParams).catch(() => null),
      pipelineAPI.detectTestSuiteDuration(apiParams).catch(() => null),
      pipelineAPI.detectTestSuiteContinuity(apiParams).catch(() => null),
    ]);

    evaluation = evalData;
    flakyDetection = flakyData;
    testFailureRate = failureRateData;
    testSuiteDuration = suiteDurationData;
    testSuiteContinuity = suiteContinuityData;

    const data = dashboardData;

    const jobsData: JobByStatusData[] = Array.isArray(data.jobs_by_status)
      ? data.jobs_by_status.map((j) => ({
          status: (j.Status || 'unknown').toLowerCase(),
          count: j.Count || 0,
        }))
      : [];

    const durationData: RunsDurationData[] = Array.isArray(data.runs_duration)
      ? data.runs_duration.map((d) => ({
          workflow: d.workflow || 'Unknown',
          value: d.value ?? 0,
          value_formatted: d.value_formatted ?? '',
          method: d.method ?? '',
          min_duration: d.min_duration ?? 0,
          min_duration_formatted: d.min_duration_formatted ?? '',
          max_duration: d.max_duration ?? 0,
          max_duration_formatted: d.max_duration_formatted ?? '',
          total_runs: d.total_runs ?? 0,
          outliers: d.outliers,
        }))
      : [];

    const runsByDayMap: Map<string, number> = Array.isArray(data.runs_by)
      ? data.runs_by.reduce((acc, item) => {
          const day = item.period || '';
          if (!day) {
            return acc;
          }
          acc.set(day, (acc.get(day) || 0) + Number(item.runs || 0));
          return acc;
        }, new Map<string, number>())
      : new Map<string, number>();

    const avgTimeData: JobsTimeData[] = Array.isArray(data.jobs_time)
      ? data.jobs_time.map((a) => ({
          job_name: a.job_name || 'Unknown',
          workflow_name: a.workflow_name,
          value: a.value || 0,
          value_formatted: a.value_formatted ?? '',
          method: a.method ?? '',
          count: a.count || 0,
          outliers: a.outliers,
        }))
      : [];

    const avgTimeByDayData: JobsTimeByDayData[] = Array.isArray(data.jobs_time_by_day)
      ? data.jobs_time_by_day.map((a) => ({
          day: a.day || 'Unknown',
          value: a.value || 0,
          value_formatted: a.value_formatted ?? '',
          method: a.method ?? '',
          count: a.count || 0,
          outliers: a.outliers,
        }))
      : [];

    const jobsSummaryData: JobSummaryData[] = Array.isArray(data.jobs_summary)
      ? data.jobs_summary.map((item) => ({
          workflow_name: item.workflow_name,
          job_name: item.job_name || 'Unknown',
          total_runs: item.total_runs || 0,
          value: item.value || 0,
          value_formatted: item.value_formatted ?? '',
          method: item.method ?? '',
          success_count: item.success_count || 0,
          failure_count: item.failure_count || 0,
          success_rate: item.success_rate || 0,
          failure_rate: item.failure_rate || 0,
          rerun_count: item.rerun_count || 0,
          outliers: item.outliers,
        }))
      : [];

    const jobsRerunsByDayData: JobRerunsByDayData[] = Array.isArray(data.jobs_reruns_by_day)
      ? data.jobs_reruns_by_day.map((item) => ({
          day: item.day || 'Unknown',
          rerun_count: item.rerun_count || 0,
        }))
      : [];

    jobsByStatus = jobsData;
    runsDurationByAggregation = {
      avg: durationData,
      min: durationData,
      max: durationData,
    };
    runsByDay = Array.from(runsByDayMap.entries())
      .map(([day, runs]) => ({ day, runs }))
      .sort((a, b) => a.day.localeCompare(b.day));
    jobsAvgTime = avgTimeData;
    jobsAvgTimeByDay = avgTimeByDayData;
    jobsDurationByWorkflow = Array.isArray(data.jobs_duration_by_workflow)
      ? data.jobs_duration_by_workflow
      : [];
    jobsSummary = jobsSummaryData;
    jobsRerunsByDay = jobsRerunsByDayData;

    if (Array.isArray(data.job_steps_time)) {
      jobStepsTime = data.job_steps_time.map((item) => ({
        name: item.name || 'Unknown',
        value: item.value || 0,
        value_formatted: item.value_formatted ?? '',
        method: item.method ?? '',
        count: item.count || 0,
        outliers: item.outliers,
      }));
      jobStepsTotalTimeFormatted = data.job_steps_time_total_minutes_formatted ?? '';
    }

    const jobStepsByDayRaw = data.job_steps_time_by_day;
    if (Array.isArray(jobStepsByDayRaw)) {
      jobStepsTimeByDay = jobStepsByDayRaw.map((item) => {
        const obj: JobStepsTimeByDayData = { day: item.day };
        item.steps.forEach((step) => {
          obj[step.name] = step.value;
        });
        return obj;
      });
    }
    outliers = [
      ...durationData.flatMap((item) =>
        toOutlierRows(`Run duration: ${item.workflow}`, item.outliers)
      ),
      ...avgTimeData.flatMap((item) => toOutlierRows(`Job time: ${item.job_name}`, item.outliers)),
      ...avgTimeByDayData.flatMap((item) =>
        toOutlierRows(`Job time by day: ${item.day}`, item.outliers)
      ),
      ...jobsSummaryData.flatMap((item) =>
        toOutlierRows(`Job summary duration: ${item.job_name}`, item.outliers)
      ),
      ...jobStepsTime.flatMap((item) => toOutlierRows(`Step time: ${item.name}`, item.outliers)),
      ...(Array.isArray(jobStepsByDayRaw)
        ? jobStepsByDayRaw.flatMap((item) =>
            item.steps.flatMap((step) =>
              toOutlierRows(`Step time by day: ${item.day} / ${step.name}`, step.outliers)
            )
          )
        : []),
    ];
  } catch (error) {
    console.error('Error fetching pipeline data:', error);
    jobsByStatus = [];
    runsDurationByAggregation = { avg: [], min: [], max: [] };
    runsByDay = [];
    jobsAvgTime = [];
    jobsAvgTimeByDay = [];
    jobsDurationByWorkflow = [];
    jobsSummary = [];
    jobsRerunsByDay = [];
    jobStepsTime = [];
    jobStepsTimeByDay = [];
    testSuiteContinuity = null;
    detailViewError = 'Failed to load pipeline detail data.';
  }

  return (
    <div className="space-y-6">
      {evaluation ? <PipelineEvaluationCard data={evaluation} method={filters.method} /> : null}

      {flakyDetection ? <FlakyTestsCard data={flakyDetection} /> : null}

      {testFailureRate ? <TestFailureRateCard data={testFailureRate} /> : null}

      {testSuiteDuration ? <TestSuiteDurationCard data={testSuiteDuration} /> : null}

      {testSuiteContinuity ? <TestSuiteContinuityCard data={testSuiteContinuity} /> : null}

      <OutliersCard rows={outliers} />

      <div className="border-t border-gray-200 pt-2">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">Detail View</h2>
      </div>

      {detailViewError ? (
        <div className="text-red-600 text-sm">{detailViewError}</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6">
            <PipelineRunsDurationCard
              dataByAggregation={runsDurationByAggregation}
              runsByDay={runsByDay}
              jobsDurationByWorkflow={jobsDurationByWorkflow}
            />
            <JobsTimeCard data={jobsAvgTime} dataByDay={jobsAvgTimeByDay} apiParams={apiParams} />
          </div>

          <JobsRerunCard data={jobsSummary} dataByDay={jobsRerunsByDay} />
          <JobsByStatusCard data={jobsByStatus} />
          {isSingleJobSelected && jobStepsTime.length > 0 && (
            <JobStepsAnalysis
              data={jobStepsTime}
              dataByDay={jobStepsTimeByDay}
              totalTimeFormatted={jobStepsTotalTimeFormatted}
              jobName={filters.jobSelector[0]}
              method={filters.method}
            />
          )}
        </>
      )}
    </div>
  );
}
