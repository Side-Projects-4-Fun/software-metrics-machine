import { screen } from '@testing-library/react';
import PipelinesPage from '@/app/dashboard/pipelines/page';
import { pipelineAPI } from '@/server/api';
import { TestSuiteContinuityBuilder } from '../builders/api-response/test-suite-continuity.builder';
import { DashboardConfigurationBuilder } from '../builders/builders';
import { PipelineDashboardBuilder } from '../builders/api-response/pipeline-dashboard.builder';
import { renderWithProviders } from '../utils/test-providers';

jest.mock('@/server/api', () => ({
  pipelineAPI: {
    dashboard: jest.fn(),
    evaluate: jest.fn(),
    detectFlakyTests: jest.fn(),
    detectTestFailureRate: jest.fn(),
    detectTestSuiteDuration: jest.fn(),
    detectTestSuiteContinuity: jest.fn(),
  },
}));

const mockPipeline = pipelineAPI as jest.Mocked<typeof pipelineAPI>;

const mockConfig = new DashboardConfigurationBuilder()
  .withDeploymentFrequencyTargets([{ pipeline: '.github/workflows/deploy.yml', job: 'deploy' }])
  .build();

function makeDashboardResponse() {
  return {
    ...new PipelineDashboardBuilder().build(),
    summary: { total_runs: 100, in_progress: 2, queued: 1 },
    jobs_by_status: [
      { Status: 'success', Count: 80 },
      { Status: 'failure', Count: 20 },
    ],
    runs_duration: [
      {
        workflow: 'ci.yml',
        value: 120,
        value_formatted: '2 h',
        method: 'average',
        min_duration: 30,
        min_duration_formatted: '30 min',
        max_duration: 300,
        max_duration_formatted: '5 h',
        total_runs: 50,
      },
    ],
    runs_by: [{ period: '2026-01-01', workflow: 'ci.yml', runs: 5 }],
    jobs_time: [
      { job_name: 'test', value: 45, value_formatted: '45 min', method: 'average', count: 50 },
    ],
    jobs_time_by_day: [
      { day: '2026-01-01', value: 50, value_formatted: '50 min', method: 'average', count: 3 },
    ],
    jobs_duration_by_workflow: [
      {
        workflow: 'ci.yml',
        jobs: { test: 45, build: 60 },
        jobs_formatted: { test: '45 min', build: '60 min' },
      },
    ],
    jobs_summary: [
      {
        job_name: 'test',
        total_runs: 50,
        value: 2,
        value_formatted: '2 min',
        method: 'average',
        success_count: 45,
        failure_count: 5,
        success_rate: 90,
        failure_rate: 10,
        rerun_count: 2,
      },
    ],
    jobs_reruns_by_day: [{ day: '2026-01-01', rerun_count: 2 }],
    job_steps_time: [
      { name: 'checkout', value: 0.5, value_formatted: '30 sec', method: 'average', count: 100 },
    ],
    job_steps_time_by_day: [
      {
        day: '2026-01-01',
        steps: [{ name: 'checkout', value: 0.5, value_formatted: '30 sec', method: 'average' }],
      },
    ],
  };
}

describe('Pipelines Dashboard - User Journey', () => {
  beforeEach(() => {
    mockPipeline.dashboard.mockResolvedValue(makeDashboardResponse());
    mockPipeline.evaluate.mockResolvedValue({
      generatedAt: '2026-01-01T00:00:00Z',
      signals: [
        {
          id: 'stability',
          title: 'Stability',
          description: 'Good',
          severity: 'good',
          category: 'stability',
          metrics: [],
        },
      ],
      summary: {
        totalRuns: 100,
        durationMinutes: 2.5,
        durationMinutes_formatted: '2.5 min',
        method: 'average',
        successRate: 80,
        failureRate: 20,
        totalReruns: 3,
      },
    });
    mockPipeline.detectFlakyTests.mockResolvedValue({
      detectorId: 'pl-flaky-tests',
      namespace: 'pl',
      total: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: Number.NaN,
      matchPercent: Number.NaN,
      matched: [],
      unmatched: [],
      summary: { flakySteps: 0, stableSteps: 0, minRuns: 2 },
    });
    mockPipeline.detectTestFailureRate.mockResolvedValue({
      detectorId: 'pl-test-failure-rate',
      namespace: 'pl',
      total: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: Number.NaN,
      matchPercent: Number.NaN,
      matched: [],
      unmatched: [],
      summary: {
        overallFailureRate: Number.NaN,
        totalRuns: 0,
        totalFailures: 0,
        failingSteps: 0,
        passingSteps: 0,
        minRuns: 2,
        minFailureRate: 0,
      },
    });
    mockPipeline.detectTestSuiteDuration.mockResolvedValue({
      detectorId: 'pl-test-suite-duration',
      namespace: 'pl',
      total: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: Number.NaN,
      matchPercent: Number.NaN,
      matched: [],
      unmatched: [],
      summary: { measuredSuites: 0, missingSuites: 0, totalSuites: 0, totalRuns: 0 },
    });
    mockPipeline.detectTestSuiteContinuity.mockResolvedValue(
      new TestSuiteContinuityBuilder().build()
    );
  });

  it('renders pipeline health summary and evaluation', async () => {
    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Pipeline Health Summary')).toBeInTheDocument();
    expect(screen.getByText('Bottleneck Analysis')).toBeInTheDocument();
  });

  it('renders flaky test detection results', async () => {
    mockPipeline.detectFlakyTests.mockResolvedValue({
      detectorId: 'pl-flaky-tests',
      namespace: 'pl',
      total: 1,
      matchedCount: 1,
      unmatchedCount: 0,
      matchRate: 1,
      matchPercent: 100,
      matched: [
        {
          item: {
            workflowPath: '.github/workflows/ci.yml',
            jobName: 'test',
            stepName: 'unit',
            runs: 2,
            successes: 1,
            failures: 1,
            flakeRate: 0.5,
            rerunFlake: false,
            outcomes: ['success', 'failure'],
            history: [],
          },
          evidence: { description: 'test / unit failed 1 of 2 runs' },
        },
      ],
      unmatched: [],
      summary: { flakySteps: 1, stableSteps: 0, minRuns: 2 },
    });

    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Flaky Test Detection')).toBeInTheDocument();
    expect(screen.getByText('1/2 failed')).toBeInTheDocument();
  });

  it('renders test failure rate results', async () => {
    mockPipeline.detectTestFailureRate.mockResolvedValue({
      detectorId: 'pl-test-failure-rate',
      namespace: 'pl',
      total: 1,
      matchedCount: 1,
      unmatchedCount: 0,
      matchRate: 1,
      matchPercent: 100,
      matched: [
        {
          item: {
            workflowPath: '.github/workflows/ci.yml',
            jobName: 'test',
            stepName: 'unit',
            runs: 2,
            successes: 1,
            failures: 1,
            failureRate: 0.5,
            outcomes: ['success', 'failure'],
            history: [],
          },
          evidence: { description: 'test / unit failed 1 of 2 runs' },
        },
      ],
      unmatched: [],
      summary: {
        overallFailureRate: 0.5,
        totalRuns: 2,
        totalFailures: 1,
        failingSteps: 1,
        passingSteps: 0,
        minRuns: 2,
        minFailureRate: 0,
      },
    });

    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Test Failure Rate')).toBeInTheDocument();
    expect(screen.getAllByText(/50\.00%/).length).toBeGreaterThan(0);
  });

  it('renders test suite duration results', async () => {
    mockPipeline.detectTestSuiteDuration.mockResolvedValue({
      detectorId: 'pl-test-suite-duration',
      namespace: 'pl',
      total: 2,
      matchedCount: 1,
      unmatchedCount: 1,
      matchRate: 0.5,
      matchPercent: 50,
      matched: [
        {
          item: {
            workflowPath: '.github/workflows/ci.yml',
            jobName: 'unit',
            runs: 2,
            totalMinutes: 30,
            averageMinutes: 15,
            medianMinutes: 15,
            minMinutes: 10,
            maxMinutes: 20,
            latestMinutes: 20,
          },
          evidence: { description: 'unit averaged 15.00 minutes across 2 runs' },
        },
      ],
      unmatched: [
        {
          workflowPath: '.github/workflows/ci.yml',
          jobName: 'ui',
          runs: 0,
          totalMinutes: 0,
          averageMinutes: 0,
          medianMinutes: 0,
          minMinutes: 0,
          maxMinutes: 0,
          latestMinutes: 0,
        },
      ],
      summary: { measuredSuites: 1, missingSuites: 1, totalSuites: 2, totalRuns: 2 },
    });

    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Test Suite Duration')).toBeInTheDocument();
    expect(screen.getByText('15.00 min avg')).toBeInTheDocument();
    expect(screen.getByText('ui (.github/workflows/ci.yml)')).toBeInTheDocument();
  });

  it('renders test suite continuity results', async () => {
    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Test Suite Continuity')).toBeInTheDocument();
    expect(screen.getByText('50.00%')).toBeInTheDocument();
    expect(screen.getByText('unit (test)')).toBeInTheDocument();
  });

  it('renders duration and performance metrics', async () => {
    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Pipeline Runs Duration')).toBeInTheDocument();
    expect(screen.getByText('Jobs Time')).toBeInTheDocument();
    expect(screen.getByText('Jobs by Status')).toBeInTheDocument();
  });

  it('renders job rerun and reliability metrics', async () => {
    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Job Reruns')).toBeInTheDocument();
  });

  it('shows error when API calls fail', async () => {
    mockPipeline.dashboard.mockRejectedValue(new Error('fail'));
    mockPipeline.evaluate.mockRejectedValue(new Error('fail'));

    const ui = await PipelinesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui, { config: mockConfig });

    expect(screen.getByText('Failed to load pipeline detail data.')).toBeInTheDocument();
  });
});
