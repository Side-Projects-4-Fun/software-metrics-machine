import React from "react";
import { renderHook, screen } from "@testing-library/react";
import InsightsSection from "@/app/dashboard/insights/page";
import { FiltersProvider, useFilters } from "@/components/filters/FiltersContext";
import { pipelineAPI, changeRequestAPI, sourceCodeAPI } from "@/server/api";
import { renderWithProviders } from './utils/test-providers';
import { ChangeRequestSummaryBuilder } from './builders/api-response/change-request-summary.builder';

jest.mock('@/server/api', () => ({
  sourceCodeAPI: {
    pairingIndex: jest.fn(),
  },
  pipelineAPI: {
    summary: jest.fn(),
    deploymentFrequency: jest.fn(),
    jobsSummary: jest.fn(),
  },
  changeRequestAPI: {
    summary: jest.fn(),
    reviewTime: jest.fn(),
  },
}));

jest.mock('@/components/charts/DeploymentFrequency', () => ({
  DeploymentFrequency: () => <div data-testid="deployment-frequency" />,
}));

const mockSourceCodeAPI = sourceCodeAPI as jest.Mocked<typeof sourceCodeAPI>;
const mockPipelineAPI = pipelineAPI as jest.Mocked<typeof pipelineAPI>;
const mockPullRequestAPI = changeRequestAPI as jest.Mocked<typeof changeRequestAPI>;

describe('Insights context', () => {
  beforeEach(() => {
    mockSourceCodeAPI.pairingIndex.mockResolvedValue(null);
    mockPipelineAPI.summary.mockResolvedValue({
      total_runs: 1,
      in_progress: 0,
      queued: 0,
      first_run: null,
      last_run: null,
    });
    mockPipelineAPI.deploymentFrequency.mockResolvedValue([
      {
        pipeline: 'deploy.yml',
        job: 'release',
        days: '2026-01-01',
        weeks: '2026-W01',
        months: '2026-01',
        daily_counts: 1,
        weekly_counts: 1,
        monthly_counts: 1,
        commits: '',
        links: '',
      },
    ]);
    mockPipelineAPI.jobsSummary.mockResolvedValue([]);
    mockPullRequestAPI.summary.mockResolvedValue(
      new ChangeRequestSummaryBuilder()
        .withTotal(0)
        .withMerged(0)
        .withClosed(0)
        .withOpen(0)
        .withFirstChangeRequest(null)
        .withLastChangeRequest(null)
        .build()
    );
    mockPullRequestAPI.reviewTime.mockResolvedValue([]);
  });

  it('provides filters context', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <FiltersProvider>{children}</FiltersProvider>
    );
    
    const { result } = renderHook(() => useFilters(), { wrapper });
    expect(result.current.filters).toBeDefined();
  });

  it('filters context has expected properties', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <FiltersProvider>{children}</FiltersProvider>
    );
    
    const { result } = renderHook(() => useFilters(), { wrapper });
    expect(result.current.filters.startDate).toBe('');
    expect(result.current.filters.endDate).toBe('');
  });

  it('renders recommendations from jobs and PR responses', async () => {
    mockPipelineAPI.jobsSummary.mockResolvedValue([
      {
        workflow_name: '.github/workflows/ci.yml',
        job_name: 'ci',
        total_runs: 10,
        value: 8,
        value_formatted: '8 min',
        method: 'average',
        success_count: 7,
        failure_count: 3,
        success_rate: 70,
        failure_rate: 30,
        rerun_count: 2,
      },
    ]);
    mockPullRequestAPI.reviewTime.mockResolvedValue([
      { author: 'alice', value: 1.25, value_formatted: '1.25 days', method: 'average' },
    ]);
    mockPullRequestAPI.summary.mockResolvedValue(
      new ChangeRequestSummaryBuilder()
        .withTotal(3)
        .withMerged(2)
        .withClosed(0)
        .withOpen(1)
        .build()
    );

    const ui = await InsightsSection({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui);

    expect(screen.getByText('Improve Pipeline Reliability')).toBeInTheDocument();
    expect(screen.getByText('Reduce Pipeline Reruns')).toBeInTheDocument();
    expect(screen.getByText('Optimize Job Duration')).toBeInTheDocument();
    expect(screen.getByText('Speed Up Code Reviews')).toBeInTheDocument();
    expect(screen.getByText('Review Open Change Requests')).toBeInTheDocument();
  });

  it('renders change request data frame dates from summary-created fields', async () => {
    mockPullRequestAPI.summary.mockResolvedValue(
      new ChangeRequestSummaryBuilder()
        .withTotal(2)
        .withMerged(1)
        .withClosed(1)
        .withOpen(0)
        .withFirstChangeRequest({ created: '2026-01-02T00:00:00Z' })
        .withLastChangeRequest({ created: '2026-01-05T00:00:00Z' })
        .build()
    );

    const ui = await InsightsSection({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui);

    expect(screen.getByText('Data frame: Jan 02, 2026 to Jan 05, 2026')).toBeInTheDocument();
  });
});
