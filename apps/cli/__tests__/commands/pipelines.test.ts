import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from 'commander';
import { commands } from '../../src';
import {
  DefaultPipelinesService,
  EnvironmentConfiguration,
  PipelineFactory,
  PipelineImplementation,
  TimeZoneProvider,
  type PipelineDashboard,
  type PipelinesRepository,
} from '@smmachine/core';
import { DeploymentFrequencyService } from '@smmachine/core/domain/pipelines/services/deployment-frequency-service';
import { Logger } from '@smmachine/utils';

type PipelineFactoryArtifacts = ReturnType<typeof PipelineFactory.create>;
type LoadPipelines = PipelinesRepository['loadPipelines'];
type FetchPipelines = PipelineFactoryArtifacts['workflowRepository']['fetchPipelines'];
type FetchJobs = PipelineFactoryArtifacts['workflowJobRepository']['fetchJobs'];

const realPipelineFactoryCreate = PipelineFactory.create.bind(PipelineFactory);

function createPipelineFactoryArtifacts(
  options: {
    loadPipelines?: LoadPipelines;
    fetchPipelines?: FetchPipelines;
    fetchJobs?: FetchJobs;
  } = {}
): PipelineFactoryArtifacts {
  const configuration = new EnvironmentConfiguration({
    storeData: '/tmp',
    gitProvider: 'github',
    githubRepository: 'owner/repo',
    githubToken: 'fake-token',
    gitRepositoryLocation: '/tmp/repo',
    timezone: 'UTC',
  });
  const artifacts = realPipelineFactoryCreate(
    configuration,
    new Logger('PipelinesTest', 'CRITICAL'),
    new TimeZoneProvider('UTC')
  );

  if (options.loadPipelines) {
    vi.spyOn(artifacts.pipelineRepository, 'loadPipelines').mockImplementation(
      options.loadPipelines
    );
  }

  if (options.fetchPipelines) {
    vi.spyOn(artifacts.workflowRepository, 'fetchPipelines').mockImplementation(
      options.fetchPipelines
    );
  }

  if (options.fetchJobs) {
    vi.spyOn(artifacts.workflowJobRepository, 'fetchJobs').mockImplementation(options.fetchJobs);
  }

  return artifacts;
}

function createPipelineDashboard(overrides: Partial<PipelineDashboard> = {}): PipelineDashboard {
  return {
    summary: {
      total_runs: 0,
      successful_runs: 0,
      failed_runs: 0,
      cancelled_runs: 0,
      skipped_runs: 0,
      timed_out_runs: 0,
      success_rate: 0,
      value: 0,
      method: 'average',
      first_run: null,
      last_run: null,
      in_progress: 0,
      queued: 0,
    },
    runs_by: [],
    runs_duration: [],
    jobs_by_status: [],
    jobs_time: [],
    jobs_time_by_day: [],
    jobs_duration_by_workflow: [],
    jobs_reruns_by_day: [],
    job_steps_time_by_day: [],
    jobs_summary: [],
    job_steps_time: [],
    ...overrides,
  };
}

describe('cli: Pipelines Commands', () => {
  let program: Command;
  let consoleSpy: ReturnType<typeof vi.spyOn>;
  let fetchPipelinesMock: ReturnType<typeof vi.fn<FetchPipelines>>;
  let fetchJobsMock: ReturnType<typeof vi.fn<FetchJobs>>;
  let dashboardMock: ReturnType<typeof vi.spyOn>;
  let runsByStatusMock: ReturnType<typeof vi.spyOn>;
  let getLeadTimeMock: ReturnType<typeof vi.spyOn>;

  const getOutput = () =>
    consoleSpy.mock.calls
      .flat()
      .filter((value: unknown): value is string => typeof value === 'string')
      .join('\n');

  beforeEach(() => {
    vi.stubEnv('SMM_STORE_DATA_AT', '/tmp');
    vi.stubEnv('OWNER_REPO_GIT_PROVIDER', 'github');
    vi.stubEnv('OWNER_REPO_GITHUB_TOKEN', 'fake-token');
    vi.stubEnv('OWNER_REPO_GIT_REPOSITORY_PATH', '/tmp/repo');

    fetchPipelinesMock = vi.fn<FetchPipelines>().mockResolvedValue([]);
    fetchJobsMock = vi.fn<FetchJobs>().mockResolvedValue([]);

    vi.spyOn(PipelineFactory, 'create').mockReturnValue(
      createPipelineFactoryArtifacts({
        fetchPipelines: fetchPipelinesMock,
        fetchJobs: fetchJobsMock,
      })
    );

    dashboardMock = vi.spyOn(PipelineImplementation.prototype, 'dashboard').mockResolvedValue(
      createPipelineDashboard({
        summary: {
          total_runs: 10,
          successful_runs: 7,
          failed_runs: 2,
          cancelled_runs: 1,
          skipped_runs: 0,
          timed_out_runs: 0,
          success_rate: 70,
          value: 42,
          method: 'average',
          first_run: null,
          last_run: null,
          in_progress: 0,
          queued: 0,
        },
        runs_by: [
          { period: '2026-07-01', workflow: 'ci.yml', runs: 2 },
          { period: '2026-07-02', workflow: 'ci.yml', runs: 1 },
          { period: '2026-07-02', workflow: 'release.yml', runs: 5 },
          { period: '2026-08-01', workflow: 'ci.yml', runs: 4 },
        ],
        runs_duration: [
          {
            workflow: 'ci.yml',
            value: 42,
            method: 'average',
            min_duration: 10,
            max_duration: 90,
            total_runs: 10,
          },
        ],
      })
    );

    runsByStatusMock = vi
      .spyOn(DefaultPipelinesService.prototype, 'getRunsByStatus')
      .mockResolvedValue([
        { status: 'completed', count: 7 },
        { status: 'in_progress', count: 2 },
        { status: 'queued', count: 1 },
      ]);

    vi.spyOn(
      DeploymentFrequencyService.prototype,
      'getDeploymentFrequencyWithAllIntervals'
    ).mockResolvedValue([
      {
        pipeline: '.github/workflows/deploy.yml',
        job: 'deploy',
        days: '2026-07-01',
        weeks: '2026-W27',
        months: '2026-07',
        daily_counts: 1,
        weekly_counts: 3,
        monthly_counts: 10,
        commits: '',
        links: '',
      },
    ]);

    getLeadTimeMock = vi.spyOn(PipelineImplementation.prototype, 'getLeadTime').mockResolvedValue([
      {
        pipeline: '.github/workflows/deploy.yml',
        job: 'deploy',
        value: 42,
        method: 'average',
        count: 10,
      },
    ]);

    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    program = commands();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('pipelines fetch', () => {
    it('forwards fetch options to workflow repository', async () => {
      await program.parseAsync(
        [
          'pipelines',
          'fetch',
          '--force',
          '--update',
          '--start-date',
          '2026-07-01',
          '--end-date',
          '2026-07-31',
          '--raw-filters',
          'status=success',
          '--by-day',
        ],
        { from: 'user' }
      );

      expect(fetchPipelinesMock).toHaveBeenCalledWith({
        forceRefresh: true,
        startDate: '2026-07-01',
        endDate: '2026-07-31',
        rawFilters: 'status=success',
        byDay: true,
        incrementalUpdate: true,
      });
    });
  });

  describe('pipelines fetch-jobs', () => {
    it('forwards fetch-jobs options to workflow jobs repository', async () => {
      await program.parseAsync(
        [
          'pipelines',
          'fetch-jobs',
          '--force',
          '--update',
          '--run-start-date',
          '2026-07-01',
          '--run-end-date',
          '2026-07-31',
          '--raw-filters',
          'branch=main',
          '--by-day',
        ],
        { from: 'user' }
      );

      expect(fetchJobsMock).toHaveBeenCalledWith({
        forceRefresh: true,
        startDate: '2026-07-01',
        endDate: '2026-07-31',
        rawFilters: 'branch=main',
        byDay: true,
        incrementalUpdate: true,
      });
    });
  });

  describe('pipelines by-status', () => {
    it('prints runs grouped by status', async () => {
      await program.parseAsync(['pipelines', 'by-status'], { from: 'user' });

      const output = getOutput();

      expect(runsByStatusMock).toHaveBeenCalled();
      expect(output).toContain('=== Pipelines by Status ===');
      expect(output).toContain('completed: 7');
      expect(output).toContain('in_progress: 2');
      expect(output).toContain('queued: 1');
    });
  });

  describe('pipelines runs-duration', () => {
    it('prints workflow and average duration in text output', async () => {
      await program.parseAsync(['pipelines', 'runs-duration', '--workflow', 'ci.yml'], {
        from: 'user',
      });

      const output = getOutput();

      expect(output).toContain('=== AVERAGE Pipeline Run Durations ===');
      expect(output).toContain('Workflow: ci.yml');
      expect(output).toContain('Average Duration: 42 min');
      expect(output).toContain('Total Runs: 10');
    });

    it('uses median method when --method=median is provided', async () => {
      await program.parseAsync(
        ['pipelines', 'runs-duration', '--method', 'median', '--workflow', 'ci.yml'],
        { from: 'user' }
      );

      const output = getOutput();

      expect(output).toContain('=== MEDIAN Pipeline Run Durations ===');
      expect(output).toContain('Median Duration: 42 min');
      expect(output).toContain('Total Runs: 10');
    });

    it('passes method to dashboard when --method is provided', async () => {
      await program.parseAsync(['pipelines', 'runs-duration', '--method', 'p95'], { from: 'user' });

      expect(dashboardMock).toHaveBeenCalledWith(expect.objectContaining({ method: 'p95' }));
    });

    it('defaults method to average when not provided', async () => {
      await program.parseAsync(['pipelines', 'runs-duration'], { from: 'user' });

      expect(dashboardMock).toHaveBeenCalledWith(expect.objectContaining({ method: 'average' }));
    });

    it('falls back to average for invalid method values', async () => {
      await program.parseAsync(['pipelines', 'runs-duration', '--method', 'foobar'], {
        from: 'user',
      });

      expect(dashboardMock).toHaveBeenCalledWith(expect.objectContaining({ method: 'average' }));
    });
  });

  describe('pipelines runs-by', () => {
    it('aggregates runs by month and pipeline when --period month is provided', async () => {
      await program.parseAsync(['pipelines', 'runs-by', '--period', 'month'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Period: month');
      expect(output).toContain('Period: 2026-07 | Total Runs: 3 | Pipeline: ci.yml');
      expect(output).toContain('Period: 2026-07 | Total Runs: 5 | Pipeline: release.yml');
      expect(output).toContain('Period: 2026-08 | Total Runs: 4 | Pipeline: ci.yml');

      expect(output).not.toContain('Period: 2026-07-01 | Total Runs: 2 | Pipeline: ci.yml');
      expect(output).not.toContain('Period: 2026-07-02 | Total Runs: 1 | Pipeline: ci.yml');
    });

    it('aggregates runs by week and pipeline when --period week is provided', async () => {
      await program.parseAsync(['pipelines', 'runs-by', '--period', 'week'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Period: week');
      expect(output).toMatch(/Period: \d{4}-W\d{2} \| Total Runs: 3 \| Pipeline: ci\.yml/);
      expect(output).toMatch(/Period: \d{4}-W\d{2} \| Total Runs: 5 \| Pipeline: release\.yml/);
      expect(output).toMatch(/Period: \d{4}-W\d{2} \| Total Runs: 4 \| Pipeline: ci\.yml/);

      expect(output).not.toContain('Period: 2026-07-01 | Total Runs: 2 | Pipeline: ci.yml');
      expect(output).not.toContain('Period: 2026-07-02 | Total Runs: 1 | Pipeline: ci.yml');
    });

    it('keeps day granularity when --period day is provided', async () => {
      await program.parseAsync(['pipelines', 'runs-by', '--period', 'day'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Period: day');
      expect(output).toContain('Period: 2026-07-01 | Total Runs: 2 | Pipeline: ci.yml');
      expect(output).toContain('Period: 2026-07-02 | Total Runs: 1 | Pipeline: ci.yml');
      expect(output).toContain('Period: 2026-07-02 | Total Runs: 5 | Pipeline: release.yml');
      expect(output).toContain('Period: 2026-08-01 | Total Runs: 4 | Pipeline: ci.yml');

      expect(output).not.toContain('Period: 2026-07 | Total Runs: 3 | Pipeline: ci.yml');
    });
  });

  describe('pipelines summary', () => {
    it('prints pipeline summary in text output', async () => {
      await program.parseAsync(['pipelines', 'summary'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('=== Pipeline Summary ===');
      expect(output).toContain('Total Runs: 10');
      expect(output).toContain('Successful Runs: 7');
      expect(output).toContain('Failed Runs: 2');
      expect(output).toContain('Success Rate: 70.0%');
      expect(output).toContain('Average Duration: 42 min');
    });

    it('forwards filter options to dashboard', async () => {
      await program.parseAsync(
        [
          'pipelines',
          'summary',
          '--start-date',
          '2026-07-01',
          '--end-date',
          '2026-07-31',
          '--raw-filters',
          'status=success',
          '--weekends',
          'exclude',
          '--outlier-mode',
          'flag',
        ],
        { from: 'user' }
      );

      expect(dashboardMock).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: '2026-07-01',
          endDate: '2026-07-31',
          rawFilters: 'status=success',
        })
      );
    });
  });

  describe('pipelines jobs-summary', () => {
    it('prints jobs summary in text output', async () => {
      dashboardMock.mockResolvedValueOnce(
        createPipelineDashboard({
          jobs_summary: [
            {
              job_name: 'build',
              total_runs: 8,
              rerun_count: 1,
              success_rate: 75,
              failure_rate: 25,
              value: 12.5,
              method: 'average',
              success_count: 6,
              failure_count: 2,
            },
          ],
        })
      );

      await program.parseAsync(['pipelines', 'jobs-summary'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('=== Pipeline Jobs Summary ===');
      expect(output).toContain('Job name: build');
      expect(output).toContain('Total Jobs: 8');
      expect(output).toContain('Reruns: 1');
      expect(output).toContain('Success rate: 75%');
      expect(output).toContain('Failure rate: 25%');
      expect(output).toContain('Average Duration Minutes: 13 min');
      expect(output).toContain('Failure count: 2');
    });
  });

  describe('pipelines jobs-time-execution', () => {
    it('prints job execution time details', async () => {
      dashboardMock.mockResolvedValueOnce(
        createPipelineDashboard({
          jobs_time: [
            {
              job_name: 'test',
              workflow_name: 'ci.yml',
              value: 30,
              method: 'average',
              count: 4,
            },
          ],
        })
      );

      await program.parseAsync(['pipelines', 'jobs-time-execution'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('=== AVERAGE Job Execution Times ===');
      expect(output).toContain('Job: test');
      expect(output).toContain('Total runs: 4');
      expect(output).toContain('Average Execution Time: 30 min');
    });

    it('uses median method when --method=median is provided', async () => {
      dashboardMock.mockResolvedValueOnce(
        createPipelineDashboard({
          jobs_time: [
            {
              job_name: 'test',
              workflow_name: 'ci.yml',
              value: 20,
              method: 'median',
              count: 4,
            },
          ],
        })
      );

      await program.parseAsync(['pipelines', 'jobs-time-execution', '--method', 'median'], {
        from: 'user',
      });

      const output = getOutput();

      expect(output).toContain('=== MEDIAN Job Execution Times ===');
      expect(output).toContain('Median Execution Time: 20 min');
    });

    it('passes method to dashboard when --method is provided', async () => {
      await program.parseAsync(['pipelines', 'jobs-time-execution', '--method', 'p90'], {
        from: 'user',
      });

      expect(dashboardMock).toHaveBeenCalledWith(expect.objectContaining({ method: 'p90' }));
    });
  });

  describe('pipelines jobs-by-status', () => {
    it('prints jobs grouped by status', async () => {
      dashboardMock.mockResolvedValueOnce(
        createPipelineDashboard({
          jobs_by_status: [
            { Status: 'success', Count: 3 },
            { Status: 'failure', Count: 1 },
          ],
        })
      );

      await program.parseAsync(['pipelines', 'jobs-by-status'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('=== Jobs by Status ===');
      expect(output).toContain('success: 3');
      expect(output).toContain('failure: 1');
    });
  });

  describe('pipelines deployment-frequency', () => {
    it('prints deployment frequency and DORA rating', async () => {
      await program.parseAsync(['pipelines', 'deployment-frequency', '--period', 'week'], {
        from: 'user',
      });

      const output = getOutput();

      expect(output).toContain('=== Deployment Frequency (DORA) ===');
      expect(output).toContain('Period: 2026-07-01 (daily), 2026-W27 (weekly), 2026-07 (monthly)');
      expect(output).toContain('Total Deployments: 1 (daily), 3 (weekly), 10 (monthly)');
      expect(output).toContain('📈 DORA Rating: High');
    });
  });

  describe('pipelines lead-time', () => {
    it('formats 42 minutes per target and rates as Elite', async () => {
      await program.parseAsync(['pipelines', 'lead-time'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('=== Lead Time for Changes (DORA) ===');
      expect(output).toContain('Target: deploy (.github/workflows/deploy.yml)');
      expect(output).toContain('Lead Time: 42 min');
      expect(output).toContain('Deployments: 10');
      expect(output).toContain('📈 DORA Rating: Elite');
    });

    it('renders every configured target when no target filter is given', async () => {
      getLeadTimeMock.mockResolvedValue([
        {
          pipeline: '.github/workflows/deploy.yml',
          job: 'deploy',
          value: 42,
          method: 'average',
          count: 10,
        },
        {
          pipeline: '.github/workflows/mobile.yml',
          job: 'deploy-mobile',
          value: 120,
          method: 'average',
          count: 4,
        },
      ]);

      await program.parseAsync(['pipelines', 'lead-time'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Target: deploy (.github/workflows/deploy.yml)');
      expect(output).toContain('Target: deploy-mobile (.github/workflows/mobile.yml)');
      expect(output).toContain('Lead Time: 2h');
    });

    it('scopes to a single target when --pipeline and --job are provided', async () => {
      await program.parseAsync(
        ['pipelines', 'lead-time', '--pipeline', 'deploy.yml', '--job', 'deploy'],
        { from: 'user' }
      );

      expect(getLeadTimeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          workflowPath: 'deploy.yml',
          jobName: 'deploy',
        })
      );
    });

    it('renders JSON output with one entry per target', async () => {
      await program.parseAsync(['pipelines', 'lead-time', '--output', 'json'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('"leadTime"');
      expect(output).toContain('"pipeline": ".github/workflows/deploy.yml"');
      expect(output).toContain('"job": "deploy"');
      expect(output).toContain('"leadTimeMinutes": 42');
      expect(output).toContain('"deployments": 10');
    });

    it('reports no deployments when no successful deployments exist', async () => {
      getLeadTimeMock.mockResolvedValue([]);

      await program.parseAsync(['pipelines', 'lead-time'], { from: 'user' });

      expect(getOutput()).toContain(
        'No successful deployments found for the configured deployment targets.'
      );
    });

    it('rates exactly 23h59m as Elite (boundary below 24 hours)', async () => {
      getLeadTimeMock.mockResolvedValue([
        {
          pipeline: '.github/workflows/deploy.yml',
          job: 'deploy',
          value: 1439,
          method: 'average',
          count: 1,
        },
      ]);

      await program.parseAsync(['pipelines', 'lead-time'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Lead Time: 23h 59m');
      expect(output).toContain('📈 DORA Rating: Elite');
    });

    it('rates exactly 24 hours as High (boundary at Elite threshold)', async () => {
      getLeadTimeMock.mockResolvedValue([
        {
          pipeline: '.github/workflows/deploy.yml',
          job: 'deploy',
          value: 1440,
          method: 'average',
          count: 1,
        },
      ]);

      await program.parseAsync(['pipelines', 'lead-time'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Lead Time: 1d');
      expect(output).toContain('📈 DORA Rating: High');
    });

    it('rates exactly 168 hours as Medium (boundary at High threshold)', async () => {
      getLeadTimeMock.mockResolvedValue([
        {
          pipeline: '.github/workflows/deploy.yml',
          job: 'deploy',
          value: 10080,
          method: 'average',
          count: 1,
        },
      ]);

      await program.parseAsync(['pipelines', 'lead-time'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Lead Time: 7d');
      expect(output).toContain('📈 DORA Rating: Medium');
    });

    it('rates exactly 720 hours as Low (boundary at Medium threshold)', async () => {
      getLeadTimeMock.mockResolvedValue([
        {
          pipeline: '.github/workflows/deploy.yml',
          job: 'deploy',
          value: 43200,
          method: 'average',
          count: 1,
        },
      ]);

      await program.parseAsync(['pipelines', 'lead-time'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('Lead Time: 30d');
      expect(output).toContain('📈 DORA Rating: Low');
    });
  });

  describe('pipelines detect test-suite-duration', () => {
    it('runs the suite duration detector and prints the report', async () => {
      const loadPipelines = vi.fn<LoadPipelines>().mockResolvedValue([]);
      vi.spyOn(PipelineFactory, 'create').mockReturnValue(
        createPipelineFactoryArtifacts({
          loadPipelines,
          fetchPipelines: fetchPipelinesMock,
          fetchJobs: fetchJobsMock,
        })
      );

      await program.parseAsync(['pipelines', 'detect', 'test-suite-duration'], { from: 'user' });

      expect(loadPipelines).toHaveBeenCalledWith({
        includeJobs: true,
        startDate: undefined,
        endDate: undefined,
        event: undefined,
      });

      const output = getOutput();
      expect(output).toContain('Test Suite Duration');
      expect(output).toContain('Configured suites');
    });
  });

  describe('pipelines detect test-suite-continuity', () => {
    it('runs the continuity detector and prints JSON with the configured threshold', async () => {
      const loadPipelines = vi.fn<LoadPipelines>().mockResolvedValue([]);
      vi.spyOn(PipelineFactory, 'create').mockReturnValue(
        createPipelineFactoryArtifacts({
          loadPipelines,
          fetchPipelines: fetchPipelinesMock,
          fetchJobs: fetchJobsMock,
        })
      );

      await program.parseAsync(
        [
          'pipelines',
          'detect',
          'test-suite-continuity',
          '--min-coverage',
          '0.5',
          '--event',
          'push',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(loadPipelines).toHaveBeenCalledWith({
        includeJobs: true,
        startDate: undefined,
        endDate: undefined,
        event: 'push',
      });

      const output = getOutput();
      expect(output).toContain('"detectorId": "pl-test-suite-continuity"');
      expect(output).toContain('"minCoverage": 0.5');
    });

    it('prints the continuity report in text output', async () => {
      const loadPipelines = vi.fn<LoadPipelines>().mockResolvedValue([]);
      vi.spyOn(PipelineFactory, 'create').mockReturnValue(
        createPipelineFactoryArtifacts({
          loadPipelines,
          fetchPipelines: fetchPipelinesMock,
          fetchJobs: fetchJobsMock,
        })
      );

      await program.parseAsync(['pipelines', 'detect', 'test-suite-continuity'], {
        from: 'user',
      });

      const output = getOutput();
      expect(output).toContain('Test Suite Continuity');
      expect(output).toContain('Configured targets');
      expect(output).toContain('Minimum coverage');
    });
  });

  describe('pipelines detect integration-test-executions', () => {
    it('runs the integration execution detector and prints JSON with filters', async () => {
      const loadPipelines = vi.fn<LoadPipelines>().mockResolvedValue([]);
      vi.spyOn(PipelineFactory, 'create').mockReturnValue(
        createPipelineFactoryArtifacts({
          loadPipelines,
          fetchPipelines: fetchPipelinesMock,
          fetchJobs: fetchJobsMock,
        })
      );

      await program.parseAsync(
        [
          'pipelines',
          'detect',
          'integration-test-executions',
          '--start-date',
          '2026-01-01',
          '--end-date',
          '2026-01-31',
          '--event',
          'push',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(loadPipelines).toHaveBeenCalledWith({
        includeJobs: true,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        event: 'push',
      });

      const output = getOutput();
      expect(output).toContain('"detectorId": "pl-integration-test-executions"');
      expect(output).toContain('"configuredIntegrationTargets": 0');
      expect(output).toContain('"totalExecutions": 0');
    });

    it('prints the integration execution report in text output', async () => {
      const loadPipelines = vi.fn<LoadPipelines>().mockResolvedValue([]);
      vi.spyOn(PipelineFactory, 'create').mockReturnValue(
        createPipelineFactoryArtifacts({
          loadPipelines,
          fetchPipelines: fetchPipelinesMock,
          fetchJobs: fetchJobsMock,
        })
      );

      await program.parseAsync(['pipelines', 'detect', 'integration-test-executions'], {
        from: 'user',
      });

      const output = getOutput();
      expect(output).toContain('Integration Test Executions');
      expect(output).toContain('Configured integration targets');
      expect(output).toContain('Total executions');
    });
  });

  it.each([
    'flaky-tests',
    'test-failure-rate',
    'test-suite-duration',
    'test-suite-continuity',
    'integration-test-executions',
  ])('pipelines detect %s forwards --event to the pipeline repository', async (detector) => {
    const loadPipelines = vi.fn<LoadPipelines>().mockResolvedValue([]);
    vi.spyOn(PipelineFactory, 'create').mockReturnValue(
      createPipelineFactoryArtifacts({
        loadPipelines,
        fetchPipelines: fetchPipelinesMock,
        fetchJobs: fetchJobsMock,
      })
    );

    await program.parseAsync(['pipelines', 'detect', detector, '--event', 'push,pull_request'], {
      from: 'user',
    });

    expect(loadPipelines).toHaveBeenCalledWith({
      includeJobs: true,
      startDate: undefined,
      endDate: undefined,
      event: 'push,pull_request',
    });
  });
});
