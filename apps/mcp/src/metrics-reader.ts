import type { CommitTicketLinkageService, EnvironmentConfiguration } from '@smmachine/core';
import {
  ArchitectureEvaluationService,
  ArchitectureService,
  BigOService,
  CodeEvaluationService,
  CodemaatService,
  createEngineeringHealthOrchestrator,
  DeploymentFrequencyService,
  FilterResolver,
  FileSystemSavedFiltersAdapter,
  HealthCheckService,
  IssuesFactory,
  IssuesDetectorService,
  CommitTicketLinkageFactory,
  OneToOneTestFilesService,
  PairingFactory,
  PipelineEvaluationService,
  PipelineFactory,
  PipelineImplementation,
  DefaultPipelinesService,
  PipelinesDetectorService,
  aggregateRunsByPeriod,
  ChangeRequestEvaluationService,
  ChangeRequestsDetectorService,
  DefaultChangeRequestsService,
  ChangeRequestFactory,
  SavedFiltersStore,
  SonarqubeEvaluationService,
  SonarqubeFactory,
  SonarQubeService,
  TestSmellsFactory,
  type ArchitectureDashboardData,
  type ArchitectureViewLevel,
  type TestSmellFramework,
  type TestSmellLanguage,
  type CodeDashboardData,
  type CodeMaatChurnOptions,
  type CodeMaatEntityFilterOptions,
  type DashboardSection,
  type EngineeringHealthEvaluationInput,
  type EngineeringHealthMetricCategory,
  type EngineeringHealthMetricId,
  type CodeMetricsRepository,
  type PairingIndexService,
  type IssuesDependencies,
  type PipelineDashboard,
  type PipelineFilters,
  type PipelineFiltersRepository,
  type ReportEntry,
  type RunsByPeriod,
  type SavedFilterEntry,
  type SonarqubeRepository,
  type TestSmellsService,
  type ChangeRequestDashboardData,
  type ChangeRequestFilters,
  type SonarqubeDashboardData,
  TimeZoneProvider,
  FileConfigurationRepository,
  CodemaatFactory,
  parseMetricCleaningOptions,
  type MetricCleaningOptions,
} from '@smmachine/core';
import { getApplicationVersion, Logger, type LogLevel } from '@smmachine/utils';
import { operationLogger } from './mcp-logger';
import type {
  ArchitectureViewArguments,
  ChangeRequestMetricsArguments,
  CodeEntityArguments,
  CodeHistoryArguments,
  DoraMetricsArguments,
  EngineeringHealthArguments,
  PipelineDashboardArguments,
  SavedFilterGetArguments,
  SavedFilterListArguments,
  SonarqubeComponentTreeArguments,
} from './validation';
import { parseCsvList } from './validation';

type MetricsReaderOptions = {
  project?: string;
  timezone?: string;
};

async function traceOperation<Payload>(
  operation: string,
  details: Record<string, unknown>,
  task: () => Promise<Payload>
): Promise<Payload> {
  operationLogger.debug(`Started ${operation}`, details);
  const startedAt = Date.now();
  try {
    const result = await task();
    operationLogger.debug(`Completed ${operation}`, {
      ...details,
      durationMs: Date.now() - startedAt,
    });
    return result;
  } catch (error) {
    operationLogger.warn(`Failed ${operation}`, {
      ...details,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

type MetricFilters = {
  startDate?: string;
  endDate?: string;
};

type CodeMetricFilters = MetricFilters & {
  authors?: string;
  includePatterns?: string;
  ignorePatterns?: string;
};

type IssueMetricFilters = MetricFilters & {
  status?: string;
};

type DeploymentMetricsResponse = {
  pipelineMetrics: Awaited<ReturnType<DefaultPipelinesService['getMetrics']>>;
  deploymentFrequency: Awaited<
    ReturnType<DefaultPipelinesService['getDeploymentFrequencyWithAllIntervals']>
  >;
  jobMetrics: Awaited<ReturnType<DefaultPipelinesService['getJobMetrics']>>;
};

type CodeMetricsResponse = {
  pairingIndex: Awaited<ReturnType<PairingIndexService['getPairingIndex']>>;
  codeChurn: Awaited<ReturnType<CodeMetricsRepository['getCodeChurn']>>;
  fileCoupling: Awaited<ReturnType<CodeMetricsRepository['getFileCoupling']>>;
};

type IssueMetricsResponse = {
  provider: IssuesDependencies['provider'];
  totalIssues: number;
  issues: Awaited<ReturnType<IssuesDependencies['issuesRepository']['getIssues']>>;
};

type FullReportResponse = {
  timestamp: string;
  changeRequests: Awaited<ReturnType<DefaultChangeRequestsService['getMetrics']>>;
  deployment: DeploymentMetricsResponse;
  code: CodeMetricsResponse;
  issues: IssueMetricsResponse;
  quality: Awaited<ReturnType<SonarQubeService['getQualityMetrics']>>;
  filters: MetricFilters;
};

type DoraMetricsResponse = {
  timestamp: string;
  deploymentFrequency: Awaited<
    ReturnType<DefaultPipelinesService['getDeploymentFrequencyWithAllIntervals']>
  >;
  doraRating: string;
  leadTime: Awaited<ReturnType<PipelineImplementation['getLeadTime']>>;
  pipelineMetrics: Awaited<ReturnType<DefaultPipelinesService['getMetrics']>>;
  jobMetrics: Awaited<ReturnType<DefaultPipelinesService['getJobMetrics']>>;
  filters: PipelineFilters;
};

type ArchitectureSnapshotSummary = Pick<
  NonNullable<Awaited<ReturnType<ArchitectureService['getSnapshot']>>>,
  'snapshotId' | 'generatedAt' | 'project' | 'branch' | 'commitCount'
>;

type ArchitectureViewResponse = {
  view: Awaited<ReturnType<ArchitectureService['getView']>>;
  snapshot: ArchitectureSnapshotSummary | null;
};

type ArchitectureSummaryResponse = ArchitectureSnapshotSummary & {
  views: Array<{
    level: ArchitectureViewLevel;
    title: string;
    nodes: number;
    edges: number;
  }>;
};

type ExportArchitectureViewResponse = {
  view: NonNullable<Awaited<ReturnType<ArchitectureService['getView']>>>;
  mermaid: string;
};

type ChangeRequestCommentsResponse =
  | Awaited<ReturnType<DefaultChangeRequestsService['getMetrics']>>
  | Awaited<ReturnType<DefaultChangeRequestsService['getMetricsByMonth']>>;

type CodeChurnResponse =
  | Awaited<ReturnType<CodeMetricsRepository['getCodeChurn']>>
  | { authorChurn: Awaited<ReturnType<CodemaatService['getAuthorChurn']>> };

type SavedFiltersResponse = {
  version: number;
  filters: SavedFilterEntry[];
  reports: ReportEntry[];
};

type ChangeRequestFilterOptionsResponse = Awaited<
  ReturnType<ReturnType<typeof ChangeRequestFactory.createFilters>['loadOptions']>
>;

function createLogger(configuration: EnvironmentConfiguration, name: string): Logger {
  return new Logger(name, {
    level: (configuration.loggingLevel || 'CRITICAL') as LogLevel,
    filePath: configuration.getLogPath(),
    storeLogs: configuration.storeLogs,
  });
}

function buildChangeRequestFiltersFromArgs(
  args: ChangeRequestMetricsArguments
): ChangeRequestFilters {
  const cleaning: MetricCleaningOptions = parseMetricCleaningOptions({
    weekends: args.weekends,
    outlierMode: args.outlierMode,
  });

  return {
    startDate: args.startDate,
    endDate: args.endDate,
    authors: args.authors ? parseCsvList(args.authors, 'authors') : undefined,
    excludeAuthors: args.excludeAuthors
      ? parseCsvList(args.excludeAuthors, 'excludeAuthors')
      : undefined,
    excludeCommenters: args.excludeCommenters
      ? parseCsvList(args.excludeCommenters, 'excludeCommenters')
      : undefined,
    labels: args.labels ? parseCsvList(args.labels, 'labels') : undefined,
    state: args.status as ChangeRequestFilters['state'],
    rawFilters: args.rawFilters,
    cleaning,
    themeWords: args.themeWords,
  };
}

function buildPipelineFiltersFromArgs(args: PipelineDashboardArguments): PipelineFilters {
  const cleaning: MetricCleaningOptions = parseMetricCleaningOptions({
    weekends: args.weekends,
    outlierMode: args.outlierMode,
  });

  return {
    startDate: args.startDate,
    endDate: args.endDate,
    workflowPath: args.workflowPath,
    status: args.status,
    conclusion: args.conclusion,
    targetBranch: args.branch,
    jobName: args.jobName,
    jobConclusion: args.jobConclusion,
    event: args.event,
    rawFilters: args.rawFilters,
    method: args.method as PipelineFilters['method'],
    cleaning,
  };
}

function buildCodeEntityFilterOptions(args: CodeEntityArguments): CodeMaatEntityFilterOptions {
  return {
    ignorePatterns: args.ignorePatterns,
    includePatterns: args.includePatterns,
    top: args.top,
    authors: args.authors,
    minCoupling: args.minCoupling,
    startDate: args.startDate,
    endDate: args.endDate,
  };
}

function buildCodeChurnOptions(args: CodeHistoryArguments): CodeMaatChurnOptions {
  return {
    startDate: args.startDate,
    endDate: args.endDate,
  };
}

function computeDoraRating(
  deploymentCounts: { daily_counts: number; weekly_counts: number; monthly_counts: number },
  period?: string
): string {
  if (period === 'day' && deploymentCounts.daily_counts >= 1) {
    return 'Elite';
  }
  if (period === 'week' && deploymentCounts.weekly_counts >= 1) {
    return 'High';
  }
  if (period === 'month' && deploymentCounts.monthly_counts >= 1) {
    return 'Medium';
  }
  return 'Low';
}

function buildSonarqubeComponentTreeOptions(args: SonarqubeComponentTreeArguments): {
  component?: string;
  depth?: number;
  metrics?: string[];
  ignore_files?: string;
  include_files?: string;
  remove_folders?: boolean;
} {
  return {
    component: args.component,
    depth: args.depth,
    metrics: args.metrics ? parseCsvList(args.metrics, 'metrics') : undefined,
    ignore_files: args.ignoreFiles,
    include_files: args.includeFiles,
    remove_folders: args.removeFolders,
  };
}

export class McpMetricsReader {
  private readonly configuration: EnvironmentConfiguration;
  private readonly timeZoneProvider: TimeZoneProvider;

  constructor(options: MetricsReaderOptions = {}) {
    const configurationRepository = new FileConfigurationRepository(
      process.env,
      options.project,
      new Logger('SmmMcpServer', 'CRITICAL')
    );

    this.configuration = configurationRepository.getActiveConfiguration();
    this.timeZoneProvider = new TimeZoneProvider(
      options.timezone || this.configuration.timezone || 'UTC'
    );
  }

  getConfiguration(): EnvironmentConfiguration {
    return this.configuration;
  }

  getTimeZoneProvider(): TimeZoneProvider {
    return this.timeZoneProvider;
  }

  async getChangeRequestMetrics(
    filters: MetricFilters
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getMetrics']>>> {
    return traceOperation(
      'getChangeRequestMetrics',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
      async () => {
        const repository = ChangeRequestFactory.create(
          this.configuration,
          createLogger(this.configuration, 'ChangeRequestsRepository'),
          this.timeZoneProvider
        );
        const service = new DefaultChangeRequestsService(
          repository,
          this.timeZoneProvider,
          createLogger(this.configuration, 'ChangeRequestsService')
        );

        return service.getMetrics(filters as ChangeRequestFilters);
      }
    );
  }

  async getDeploymentMetrics(filters: MetricFilters): Promise<DeploymentMetricsResponse> {
    return traceOperation(
      'getDeploymentMetrics',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesRepository'),
          this.timeZoneProvider
        );
        const service = new DefaultPipelinesService(
          repositories.pipelineRepository,
          this.configuration,
          createLogger(this.configuration, 'PipelinesService'),
          this.timeZoneProvider
        );
        const pipelineFilters = filters as PipelineFilters;

        const metrics = await service.getMetrics(pipelineFilters);
        const frequency = await service.getDeploymentFrequencyWithAllIntervals(pipelineFilters);
        const jobMetrics = await service.getJobMetrics(pipelineFilters);

        return {
          pipelineMetrics: metrics,
          deploymentFrequency: frequency,
          jobMetrics,
        };
      }
    );
  }

  async getCodeMetrics(filters: CodeMetricFilters = {}): Promise<CodeMetricsResponse> {
    return traceOperation(
      'getCodeMetrics',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        authors: filters.authors,
        includePatterns: filters.includePatterns,
        ignorePatterns: filters.ignorePatterns,
      },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        const pairingService = PairingFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PairingService'),
          this.timeZoneProvider
        );

        operationLogger.debug('getCodeMetrics: retrieving pairing index');
        const pairing = await pairingService.getPairingIndex(filters);
        operationLogger.debug('getCodeMetrics: retrieving code churn');
        const churn = await codeRepository.getCodeChurn(filters as CodeMaatChurnOptions);
        operationLogger.debug('getCodeMetrics: retrieving file coupling');
        const coupling = await codeRepository.getFileCoupling({
          authors: filters.authors ? parseCsvList(filters.authors, 'authors') : undefined,
          includePatterns: filters.includePatterns,
          ignorePatterns: filters.ignorePatterns,
        });

        return {
          pairingIndex: pairing,
          codeChurn: churn,
          fileCoupling: coupling,
        };
      }
    );
  }

  async getIssueMetrics(filters: IssueMetricFilters = {}): Promise<IssueMetricsResponse> {
    return traceOperation(
      'getIssueMetrics',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        status: filters.status,
      },
      async () => {
        const { issuesRepository, provider } = IssuesFactory.create(
          this.configuration,
          createLogger(this.configuration, 'IssuesRepository'),
          this.timeZoneProvider
        );
        const issues = await issuesRepository.getIssues(filters);

        return {
          provider,
          totalIssues: issues.length,
          issues,
        };
      }
    );
  }

  async detectBddStyle(
    filters: IssueMetricFilters & { labels?: string } = {}
  ): Promise<Awaited<ReturnType<IssuesDetectorService['detectBddStyle']>>> {
    return traceOperation(
      'detectBddStyle',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        status: filters.status,
        labels: filters.labels,
      },
      async () => {
        const { issuesRepository } = IssuesFactory.create(
          this.configuration,
          createLogger(this.configuration, 'IssuesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new IssuesDetectorService(issuesRepository);

        return service.detectBddStyle({
          startDate: filters.startDate,
          endDate: filters.endDate,
          status: filters.status,
          labels: filters.labels ? parseCsvList(filters.labels, 'labels') : undefined,
        });
      }
    );
  }

  async detectAuthorProportion(
    filters: IssueMetricFilters & { labels?: string } = {}
  ): Promise<Awaited<ReturnType<IssuesDetectorService['detectAuthorProportion']>>> {
    return traceOperation(
      'detectAuthorProportion',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        status: filters.status,
        labels: filters.labels,
      },
      async () => {
        const { issuesRepository } = IssuesFactory.create(
          this.configuration,
          createLogger(this.configuration, 'IssuesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new IssuesDetectorService(issuesRepository);

        return service.detectAuthorProportion({
          startDate: filters.startDate,
          endDate: filters.endDate,
          status: filters.status,
          labels: filters.labels ? parseCsvList(filters.labels, 'labels') : undefined,
        });
      }
    );
  }

  async detectBugRatio(
    filters: IssueMetricFilters & { labels?: string } = {}
  ): Promise<Awaited<ReturnType<IssuesDetectorService['detectBugRatio']>>> {
    return traceOperation(
      'detectBugRatio',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        status: filters.status,
        labels: filters.labels,
      },
      async () => {
        const { issuesRepository } = IssuesFactory.create(
          this.configuration,
          createLogger(this.configuration, 'IssuesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new IssuesDetectorService(issuesRepository);

        return service.detectBugRatio({
          startDate: filters.startDate,
          endDate: filters.endDate,
          status: filters.status,
          labels: filters.labels ? parseCsvList(filters.labels, 'labels') : undefined,
        });
      }
    );
  }

  async detectScopeUpdates(
    filters: IssueMetricFilters & { labels?: string } = {}
  ): Promise<Awaited<ReturnType<IssuesDetectorService['detectScopeUpdates']>>> {
    return traceOperation(
      'detectScopeUpdates',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        status: filters.status,
        labels: filters.labels,
      },
      async () => {
        const { issuesRepository } = IssuesFactory.create(
          this.configuration,
          createLogger(this.configuration, 'IssuesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new IssuesDetectorService(issuesRepository);

        return service.detectScopeUpdates({
          startDate: filters.startDate,
          endDate: filters.endDate,
          status: filters.status,
          labels: filters.labels ? parseCsvList(filters.labels, 'labels') : undefined,
        });
      }
    );
  }

  async detectSpikeProportion(
    filters: IssueMetricFilters & { labels?: string } = {}
  ): Promise<Awaited<ReturnType<IssuesDetectorService['detectSpikeProportion']>>> {
    return traceOperation(
      'detectSpikeProportion',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        status: filters.status,
        labels: filters.labels,
      },
      async () => {
        const { issuesRepository } = IssuesFactory.create(
          this.configuration,
          createLogger(this.configuration, 'IssuesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new IssuesDetectorService(issuesRepository);

        return service.detectSpikeProportion({
          startDate: filters.startDate,
          endDate: filters.endDate,
          status: filters.status,
          labels: filters.labels ? parseCsvList(filters.labels, 'labels') : undefined,
        });
      }
    );
  }

  async detectCommitTicketLinkage(): Promise<
    Awaited<ReturnType<CommitTicketLinkageService['detectCommitTicketLinkage']>>
  > {
    return traceOperation(
      'detectCommitTicketLinkage',
      {
        project: this.configuration.githubRepository,
      },
      async () => {
        const service = CommitTicketLinkageFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CommitTicketLinkageService')
        );

        return service.detectCommitTicketLinkage();
      }
    );
  }

  async getQualityMetrics(
    filters: MetricFilters = {}
  ): Promise<Awaited<ReturnType<SonarQubeService['getQualityMetrics']>>> {
    return traceOperation(
      'getQualityMetrics',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
      async () => {
        const repository = SonarqubeFactory.create(
          this.configuration,
          createLogger(this.configuration, 'SonarqubeRepository')
        );
        const service = new SonarQubeService(
          repository,
          createLogger(this.configuration, 'SonarQubeService')
        );

        return service.getQualityMetrics(filters);
      }
    );
  }

  async getFullReport(filters: MetricFilters = {}): Promise<FullReportResponse> {
    return traceOperation(
      'getFullReport',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
      async () => {
        operationLogger.debug(
          'getFullReport: fetching change requests, deployment, code, issues, quality'
        );
        const [changeRequests, deployment, code, issues, quality] = await Promise.all([
          this.getChangeRequestMetrics(filters),
          this.getDeploymentMetrics(filters),
          this.getCodeMetrics(filters),
          this.getIssueMetrics(filters),
          this.getQualityMetrics(filters),
        ]);

        return {
          timestamp: new Date().toISOString(),
          changeRequests,
          deployment,
          code,
          issues,
          quality,
          filters,
        };
      }
    );
  }

  async getEngineeringHealthEvaluation(
    args: EngineeringHealthArguments
  ): Promise<
    Awaited<ReturnType<ReturnType<typeof createEngineeringHealthOrchestrator>['evaluate']>>
  > {
    return traceOperation(
      'getEngineeringHealthEvaluation',
      {
        project: this.configuration.githubRepository,
        metric: args.metric,
        category: args.category,
        startDate: args.startDate,
        endDate: args.endDate,
        compareStartDate: args.compareStartDate,
        compareEndDate: args.compareEndDate,
      },
      async () => {
        const orchestrator = createEngineeringHealthOrchestrator(
          this.configuration,
          createLogger(this.configuration, 'EngineeringHealthOrchestrator'),
          this.timeZoneProvider
        );

        const metricIds = parseCsvList(args.metric, 'metric') as
          EngineeringHealthMetricId[] | undefined;
        const category = args.category as EngineeringHealthMetricCategory | undefined;
        const hasPrevious = Boolean(args.compareStartDate || args.compareEndDate);

        const input: EngineeringHealthEvaluationInput = {
          metrics: metricIds,
          category,
          current: {
            startDate: args.startDate,
            endDate: args.endDate,
            changeRequestLabels: parseCsvList(args.changeRequestLabels, 'changeRequestLabels'),
            rawFilters: args.rawFilters,
            period: args.period,
            weekends: args.weekends,
            outlierMode: args.outlierMode,
          },
          previous: hasPrevious
            ? {
                startDate: args.compareStartDate,
                endDate: args.compareEndDate,
                changeRequestLabels: parseCsvList(args.changeRequestLabels, 'changeRequestLabels'),
                rawFilters: args.rawFilters,
                period: args.period,
                weekends: args.weekends,
                outlierMode: args.outlierMode,
              }
            : undefined,
        };

        operationLogger.debug('getEngineeringHealthEvaluation: evaluating orchestrator', {
          metricCount: metricIds?.length ?? 'all',
          hasComparison: hasPrevious,
        });

        return orchestrator.evaluate(input);
      }
    );
  }

  async getDoraMetrics(args: DoraMetricsArguments): Promise<DoraMetricsResponse> {
    return traceOperation(
      'getDoraMetrics',
      {
        project: this.configuration.githubRepository,
        workflowPath: args.workflowPath,
        branch: args.branch,
        startDate: args.startDate,
        endDate: args.endDate,
        rawFilters: args.rawFilters,
        filter: args.filter,
        period: args.period,
      },
      async () => {
        const resolved = await this.resolvePipelineArgs(
          args as unknown as PipelineDashboardArguments
        );

        const pipelineArtifacts = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'DoraPipelineRepository'),
          this.timeZoneProvider
        );

        const cleaning = parseMetricCleaningOptions({
          weekends: args.weekends,
          outlierMode: args.outlierMode,
        });

        const baseFilters = {
          startDate: resolved.startDate ?? args.startDate,
          endDate: resolved.endDate ?? args.endDate,
          workflowPath: resolved.workflowPath ?? args.workflowPath,
          status: resolved.status ?? args.status,
          conclusion: resolved.conclusion ?? args.conclusion,
          targetBranch: resolved.branch ?? args.branch,
          jobName: resolved.jobName ?? args.jobName,
          event: resolved.event ?? args.event,
          rawFilters: resolved.rawFilters ?? args.rawFilters,
          cleaning,
        };

        const pipelinesService = new DefaultPipelinesService(
          pipelineArtifacts.pipelineRepository,
          this.configuration,
          createLogger(this.configuration, 'DoraPipelinesService'),
          this.timeZoneProvider
        );

        const deploymentFrequencyService = new DeploymentFrequencyService(
          pipelineArtifacts.pipelineRepository,
          this.configuration.getDeploymentFrequencyTargets(),
          createLogger(this.configuration, 'DeploymentFrequencyService'),
          this.timeZoneProvider
        );

        const pipelineImplementation = new PipelineImplementation(
          pipelineArtifacts.pipelineRepository,
          this.configuration.getDeploymentFrequencyTargets(),
          createLogger(this.configuration, 'DoraPipelineImplementation'),
          this.timeZoneProvider
        );

        operationLogger.debug(
          'getDoraMetrics: fetching deployment frequency, pipeline and job metrics'
        );
        const [deploymentFrequency, pipelineMetrics, jobMetrics, leadTime] = await Promise.all([
          deploymentFrequencyService.getDeploymentFrequencyWithAllIntervals(baseFilters),
          pipelinesService.getMetrics(baseFilters),
          pipelinesService.getJobMetrics(baseFilters),
          pipelineImplementation.getLeadTime(baseFilters),
        ]);

        const doraRating = computeDoraRating(
          {
            daily_counts:
              (deploymentFrequency as Array<{ daily_counts: number }>)[0]?.daily_counts ?? 0,
            weekly_counts:
              (deploymentFrequency as Array<{ weekly_counts: number }>)[0]?.weekly_counts ?? 0,
            monthly_counts:
              (deploymentFrequency as Array<{ monthly_counts: number }>)[0]?.monthly_counts ?? 0,
          },
          args.period
        );

        return {
          timestamp: new Date().toISOString(),
          deploymentFrequency,
          doraRating,
          leadTime,
          pipelineMetrics,
          jobMetrics,
          filters: baseFilters,
        };
      }
    );
  }

  async listArchitectureSnapshots(): Promise<
    Awaited<ReturnType<ArchitectureService['listSnapshots']>>
  > {
    return traceOperation(
      'listArchitectureSnapshots',
      { project: this.configuration.githubRepository },
      async () => {
        const service = new ArchitectureService(
          this.configuration,
          createLogger(this.configuration, 'ArchitectureService')
        );

        return service.listSnapshots();
      }
    );
  }

  async getArchitectureView(args: ArchitectureViewArguments): Promise<ArchitectureViewResponse> {
    return traceOperation(
      'getArchitectureView',
      {
        project: this.configuration.githubRepository,
        level: args.level,
        snapshotId: args.snapshotId,
      },
      async () => {
        const service = new ArchitectureService(
          this.configuration,
          createLogger(this.configuration, 'ArchitectureService')
        );

        const level = (args.level || 'container') as ArchitectureViewLevel;
        const view = await service.getView(level, args.snapshotId, {
          ignorePatterns: args.ignorePatterns,
          includePatterns: args.includePatterns,
        });

        const snapshot = await service.getSnapshot(args.snapshotId);

        return {
          view,
          snapshot: snapshot
            ? {
                snapshotId: snapshot.snapshotId,
                generatedAt: snapshot.generatedAt,
                project: snapshot.project,
                branch: snapshot.branch,
                commitCount: snapshot.commitCount,
              }
            : null,
        };
      }
    );
  }

  async evaluateChangeRequests(
    filters: MetricFilters = {}
  ): Promise<Awaited<ReturnType<ChangeRequestEvaluationService['evaluate']>>> {
    return traceOperation(
      'evaluateChangeRequests',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
      async () => {
        const repository = ChangeRequestFactory.create(
          this.configuration,
          createLogger(this.configuration, 'ChangeRequestsRepository'),
          this.timeZoneProvider
        );
        const service = new DefaultChangeRequestsService(
          repository,
          this.timeZoneProvider,
          createLogger(this.configuration, 'ChangeRequestsService')
        );
        const evaluationService = new ChangeRequestEvaluationService();

        const changeRequestFilters = filters as ChangeRequestFilters;

        const [
          summary,
          reviewTime,
          openTime,
          byAuthor,
          commentsByAuthor,
          firstCommentTime,
          descriptionQuality,
          throughputRaw,
        ] = await Promise.all([
          service.getSummary(changeRequestFilters),
          service.getReviewTime(changeRequestFilters, 20),
          service.getOpenTimeBy(changeRequestFilters),
          service.getByAuthor(changeRequestFilters, 20),
          service.getCommentsByAuthor(changeRequestFilters, 20),
          service.getFirstCommentTime(changeRequestFilters, 20),
          service.getDescriptionQuality(changeRequestFilters, 10),
          service.getThroughTime(changeRequestFilters),
        ]);

        const throughput = [throughputRaw]
          .flat()
          .reduce<Array<{ period: string; opened: number; closed: number }>>((acc, item) => {
            const existing = acc.find((e) => e.period === item.date);
            if (existing) {
              if (item.kind === 'Opened') existing.opened += item.count;
              if (item.kind === 'Closed') existing.closed += item.count;
            } else {
              acc.push({
                period: item.date,
                opened: item.kind === 'Opened' ? item.count : 0,
                closed: item.kind === 'Closed' ? item.count : 0,
              });
            }
            return acc;
          }, [])
          .sort((a, b) => a.period.localeCompare(b.period));

        const unwrap = <Payload>(wrapped: { result: Payload } | Payload): Payload =>
          (wrapped && typeof wrapped === 'object' && 'result' in wrapped
            ? wrapped.result
            : wrapped) as Payload;

        const dashboardData: ChangeRequestDashboardData = {
          summary: summary
            ? (unwrap(
                summary as { result: unknown } | unknown
              ) as ChangeRequestDashboardData['summary'])
            : null,
          reviewTime: Array.isArray(unwrap(reviewTime))
            ? (unwrap(reviewTime) as ChangeRequestDashboardData['reviewTime'])
            : [],
          openTime: Array.isArray(openTime) ? openTime : [],
          byAuthor: Array.isArray(unwrap(byAuthor))
            ? (unwrap(byAuthor) as ChangeRequestDashboardData['byAuthor'])
            : [],
          commentsByAuthor: Array.isArray(unwrap(commentsByAuthor))
            ? (unwrap(commentsByAuthor) as ChangeRequestDashboardData['commentsByAuthor'])
            : [],
          firstCommentTime: Array.isArray(unwrap(firstCommentTime))
            ? (unwrap(firstCommentTime) as ChangeRequestDashboardData['firstCommentTime'])
            : [],
          descriptionQuality,
          throughput,
        };

        return evaluationService.evaluate(dashboardData);
      }
    );
  }

  async evaluatePipelines(
    filters: MetricFilters = {}
  ): Promise<Awaited<ReturnType<PipelineEvaluationService['evaluate']>>> {
    return traceOperation(
      'evaluatePipelines',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
      },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesRepository'),
          this.timeZoneProvider
        );
        const pipelineImpl = new PipelineImplementation(
          repositories.pipelineRepository,
          this.configuration.getDeploymentFrequencyTargets(),
          createLogger(this.configuration, 'PipelineImplementation'),
          this.timeZoneProvider
        );
        const evaluationService = new PipelineEvaluationService();

        const pipelineFilters = filters as PipelineFilters;
        const dashboard: PipelineDashboard = await pipelineImpl.dashboard(pipelineFilters);

        return evaluationService.evaluate(dashboard);
      }
    );
  }

  async detectFlakyTests(
    filters: MetricFilters & { event?: string; minRuns?: number } = {}
  ): Promise<Awaited<ReturnType<PipelinesDetectorService['detectFlakyTests']>>> {
    return traceOperation(
      'detectFlakyTests',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        event: filters.event,
        minRuns: filters.minRuns,
      },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new PipelinesDetectorService(
          repositories.pipelineRepository,
          this.configuration
        );

        return service.detectFlakyTests({
          startDate: filters.startDate,
          endDate: filters.endDate,
          event: filters.event,
          minRuns: filters.minRuns,
        });
      }
    );
  }

  async detectTestFailureRate(
    filters: MetricFilters & { event?: string; minRuns?: number; minFailureRate?: number } = {}
  ): Promise<Awaited<ReturnType<PipelinesDetectorService['detectTestFailureRate']>>> {
    return traceOperation(
      'detectTestFailureRate',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        event: filters.event,
        minRuns: filters.minRuns,
        minFailureRate: filters.minFailureRate,
      },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new PipelinesDetectorService(
          repositories.pipelineRepository,
          this.configuration
        );

        return service.detectTestFailureRate({
          startDate: filters.startDate,
          endDate: filters.endDate,
          event: filters.event,
          minRuns: filters.minRuns,
          minFailureRate: filters.minFailureRate,
        });
      }
    );
  }

  async detectTestSuiteDuration(
    filters: MetricFilters & { event?: string; minRuns?: number } = {}
  ): Promise<Awaited<ReturnType<PipelinesDetectorService['detectTestSuiteDuration']>>> {
    return traceOperation(
      'detectTestSuiteDuration',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        event: filters.event,
        minRuns: filters.minRuns,
      },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new PipelinesDetectorService(
          repositories.pipelineRepository,
          this.configuration
        );

        return service.detectTestSuiteDuration({
          startDate: filters.startDate,
          endDate: filters.endDate,
          event: filters.event,
          minRuns: filters.minRuns,
        });
      }
    );
  }

  async detectTestSuiteContinuity(
    filters: MetricFilters & { event?: string; minCoverage?: number } = {}
  ): Promise<Awaited<ReturnType<PipelinesDetectorService['detectTestSuiteContinuity']>>> {
    return traceOperation(
      'detectTestSuiteContinuity',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        event: filters.event,
        minCoverage: filters.minCoverage,
      },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new PipelinesDetectorService(
          repositories.pipelineRepository,
          this.configuration
        );

        return service.detectTestSuiteContinuity({
          startDate: filters.startDate,
          endDate: filters.endDate,
          event: filters.event,
          minCoverage: filters.minCoverage,
        });
      }
    );
  }

  async detectIntegrationTestExecutions(
    filters: MetricFilters & { event?: string } = {}
  ): Promise<Awaited<ReturnType<PipelinesDetectorService['detectIntegrationTestExecutions']>>> {
    return traceOperation(
      'detectIntegrationTestExecutions',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        event: filters.event,
      },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesDetectorRepository'),
          this.timeZoneProvider
        );
        const service = new PipelinesDetectorService(
          repositories.pipelineRepository,
          this.configuration
        );

        return service.detectIntegrationTestExecutions({
          startDate: filters.startDate,
          endDate: filters.endDate,
          event: filters.event,
        });
      }
    );
  }

  async getTestSmells(
    filters: { language?: TestSmellLanguage; framework?: TestSmellFramework } = {}
  ): Promise<Awaited<ReturnType<TestSmellsService['getTestSmells']>>> {
    return traceOperation(
      'getTestSmells',
      {
        project: this.configuration.githubRepository,
        language: filters.language,
        framework: filters.framework,
      },
      async () => {
        const service = TestSmellsFactory.createService(
          this.configuration,
          createLogger(this.configuration, 'TestSmellsService')
        );

        return service.getTestSmells({
          language: filters.language,
          framework: filters.framework,
        });
      }
    );
  }

  async detectOneToOneTestFiles(
    filters: { includePatterns?: string; ignorePatterns?: string } = {}
  ): Promise<Awaited<ReturnType<OneToOneTestFilesService['detectOneToOneTestFiles']>>> {
    return traceOperation(
      'detectOneToOneTestFiles',
      {
        project: this.configuration.githubRepository,
        includePatterns: filters.includePatterns,
        ignorePatterns: filters.ignorePatterns,
      },
      async () => {
        const service = new OneToOneTestFilesService(this.configuration);

        return service.detectOneToOneTestFiles({
          includePatterns: filters.includePatterns,
          ignorePatterns: filters.ignorePatterns,
        });
      }
    );
  }

  async evaluateCode(
    filters: CodeMetricFilters = {}
  ): Promise<Awaited<ReturnType<CodeEvaluationService['evaluate']>>> {
    return traceOperation(
      'evaluateCode',
      {
        project: this.configuration.githubRepository,
        startDate: filters.startDate,
        endDate: filters.endDate,
        authors: filters.authors,
        includePatterns: filters.includePatterns,
        ignorePatterns: filters.ignorePatterns,
      },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        const pairingService = PairingFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PairingService'),
          this.timeZoneProvider
        );
        const bigOService = new BigOService(this.configuration);
        const sonarqubeRepository = SonarqubeFactory.create(
          this.configuration,
          createLogger(this.configuration, 'SonarqubeRepository')
        );
        const evaluationService = new CodeEvaluationService();

        const entityFilterOptions: CodeMaatEntityFilterOptions = {
          includePatterns: filters.includePatterns,
          ignorePatterns: filters.ignorePatterns,
          authors: filters.authors,
        };

        const [
          entityChurn,
          coupling,
          entityEffort,
          churnResult,
          entityOwnership,
          pairing,
          bigOFiles,
          sonarqubeComponents,
        ] = await Promise.all([
          codeRepository.getEntityChurn(entityFilterOptions),
          codeRepository.getFileCoupling({ ...entityFilterOptions, sortBy: 'degree' as const }),
          codeRepository.getEntityEffort(entityFilterOptions),
          codeRepository.getCodeChurn({
            startDate: filters.startDate,
            endDate: filters.endDate,
          } as CodeMaatChurnOptions),
          codeRepository.getEntityOwnership(entityFilterOptions),
          pairingService.getPairingIndex(filters).catch(() => null),
          bigOService.listFiles({ limit: 200 }).catch(() => []),
          sonarqubeRepository
            .loadComponentTree({ metrics: ['complexity', 'coverage'], depth: -1 })
            .catch(() => []),
        ]);

        const dashboardData: CodeDashboardData = {
          entityChurn: Array.isArray(entityChurn) ? entityChurn : [],
          coupling: Array.isArray(coupling) ? coupling : [],
          entityEffort: Array.isArray(entityEffort) ? entityEffort : [],
          codeChurn: churnResult && Array.isArray(churnResult.data) ? churnResult.data : [],
          entityOwnership: Array.isArray(entityOwnership) ? entityOwnership : [],
          pairing: {
            pairingIndexPercentage: pairing?.pairingIndexPercentage ?? 0,
            totalAnalyzedCommits: pairing?.totalAnalyzedCommits ?? 0,
            pairedCommits: pairing?.pairedCommits ?? 0,
            topPairs: (pairing?.topPairings || []).map((p) => ({
              author: p.author,
              coAuthor: p.coAuthor,
              pairedCommits: p.pairedCommits,
            })),
          },
          bigOFiles: Array.isArray(bigOFiles) ? bigOFiles : [],
          crapMetrics: evaluationService.listCrapMetrics(
            Array.isArray(sonarqubeComponents) ? sonarqubeComponents : []
          ),
        };

        return evaluationService.evaluate(dashboardData);
      }
    );
  }

  async evaluateQuality(): Promise<Awaited<ReturnType<SonarqubeEvaluationService['evaluate']>>> {
    return traceOperation(
      'evaluateQuality',
      { project: this.configuration.githubRepository },
      async () => {
        const repository = SonarqubeFactory.create(
          this.configuration,
          createLogger(this.configuration, 'SonarqubeRepository')
        );
        const evaluationService = new SonarqubeEvaluationService();

        const [quality, componentTree] = await Promise.all([
          repository.loadAll().catch(() => null),
          repository
            .loadComponentTree({
              metrics: ['complexity', 'cognitive_complexity', 'ncloc', 'coverage', 'sqale_rating'],
            })
            .catch(() => []),
        ]);

        const metricNumber = (
          measures: Array<{
            metric?: string;
            name?: string;
            key?: string;
            value?: string | number;
          }>,
          metric: string
        ): number => {
          const measure = measures.find(
            (item) => item.metric === metric || item.name === metric || item.key === metric
          );
          const numeric = Number(measure?.value ?? 0);
          return Number.isFinite(numeric) ? numeric : 0;
        };

        const dashboardData: SonarqubeDashboardData = {
          quality: quality
            ? {
                reliabilityRating: metricNumber(quality.measures, 'reliability_rating'),
                securityRating: metricNumber(quality.measures, 'security_rating'),
                maintainabilityRating: metricNumber(quality.measures, 'sqale_rating'),
                duplicationDensity: metricNumber(quality.measures, 'duplicated_lines_density'),
              }
            : null,
          componentTree: componentTree.map((c) => ({
            key: c.key,
            name: c.name,
            complexity: metricNumber(c.measures, 'complexity'),
            cognitiveComplexity: metricNumber(c.measures, 'cognitive_complexity'),
            ncloc: metricNumber(c.measures, 'ncloc'),
            coverage: metricNumber(c.measures, 'coverage'),
            maintainabilityRating: metricNumber(c.measures, 'sqale_rating'),
          })),
        };

        return evaluationService.evaluate(dashboardData);
      }
    );
  }

  async evaluateArchitecture(
    args: ArchitectureViewArguments
  ): Promise<Awaited<ReturnType<ArchitectureEvaluationService['evaluate']>>> {
    return traceOperation(
      'evaluateArchitecture',
      {
        project: this.configuration.githubRepository,
        level: args.level,
        snapshotId: args.snapshotId,
      },
      async () => {
        const service = new ArchitectureService(
          this.configuration,
          createLogger(this.configuration, 'ArchitectureService')
        );
        const evaluationService = new ArchitectureEvaluationService();

        const level: ArchitectureViewLevel =
          args.level === 'context' ||
          args.level === 'container' ||
          args.level === 'component' ||
          args.level === 'code'
            ? args.level
            : 'container';

        const snapshot = await service.getSnapshot(args.snapshotId);
        let viewResult = snapshot?.views.find((v) => v.level === level) || null;

        if (snapshot && viewResult && (args.ignorePatterns || args.includePatterns)) {
          const filtered = await service.getView(level, snapshot.snapshotId, {
            ignorePatterns: args.ignorePatterns,
            includePatterns: args.includePatterns,
          });
          viewResult = filtered || viewResult;
        }

        if (!snapshot || !viewResult) {
          return {
            generatedAt: new Date().toISOString(),
            signals: [
              {
                id: 'no_snapshot',
                title: 'No architecture snapshot available',
                description:
                  'Generate an architecture snapshot via `smm architecture generate` before running evaluation.',
                severity: 'good',
                category: 'structure',
                metrics: [],
              },
            ],
            summary: {
              totalContainers: 0,
              totalEdges: 0,
              avgConfidence: 0,
              orphanNodes: 0,
            },
          };
        }

        const dashboardData: ArchitectureDashboardData = {
          snapshotId: snapshot.snapshotId,
          generatedAt: snapshot.generatedAt,
          commitCount: snapshot.commitCount,
          view: {
            level: viewResult.level,
            title: viewResult.title,
            nodes: viewResult.nodes.map((n) => ({
              id: n.id,
              kind: n.kind,
              name: n.name,
              technology: n.technology,
            })),
            edges: viewResult.edges.map((e) => ({
              id: e.id,
              source: e.source,
              target: e.target,
              confidence: e.confidence,
            })),
          },
        };

        return evaluationService.evaluate(dashboardData);
      }
    );
  }

  async listBigOFiles(options?: {
    search?: string;
    ignorePatterns?: string;
    includePatterns?: string;
    limit?: number;
  }): Promise<Awaited<ReturnType<BigOService['listFiles']>>> {
    return traceOperation(
      'listBigOFiles',
      { project: this.configuration.githubRepository },
      async () => {
        const bigOService = new BigOService(this.configuration);
        return bigOService.listFiles({
          search: options?.search,
          ignorePatterns: options?.ignorePatterns,
          includePatterns: options?.includePatterns,
          limit: options?.limit ?? 200,
        });
      }
    );
  }

  async analyzeBigOFile(
    filePath: string
  ): Promise<Awaited<ReturnType<BigOService['analyzeFile']>>> {
    return traceOperation(
      'analyzeBigOFile',
      { project: this.configuration.githubRepository, filePath },
      async () => {
        const bigOService = new BigOService(this.configuration);
        return bigOService.analyzeFile(filePath);
      }
    );
  }

  async healthCheck(
    providerFilter?: string,
    maxGapDays?: number
  ): Promise<Awaited<ReturnType<HealthCheckService['generateReport']>>> {
    return traceOperation(
      'healthCheck',
      { project: this.configuration.githubRepository, providerFilter, maxGapDays },
      async () => {
        const service = new HealthCheckService();
        return service.generateReport(
          this.configuration,
          providerFilter || 'all',
          maxGapDays ?? 30
        );
      }
    );
  }

  getVersion(): { version: string; name: string } {
    return {
      version: getApplicationVersion(),
      name: 'software-metrics-machine',
    };
  }

  async listChangeRequestFilterOptions(): Promise<ChangeRequestFilterOptionsResponse> {
    return traceOperation(
      'listChangeRequestFilterOptions',
      { project: this.configuration.githubRepository },
      async () => {
        const filtersRepository = ChangeRequestFactory.createFilters(
          this.configuration,
          createLogger(this.configuration, 'ChangeRequestFiltersRepository')
        );
        return filtersRepository.loadOptions();
      }
    );
  }

  async listPipelineFilterOptions(): Promise<
    Awaited<ReturnType<PipelineFiltersRepository['loadOptions']>>
  > {
    return traceOperation(
      'listPipelineFilterOptions',
      { project: this.configuration.githubRepository },
      async () => {
        const repositories = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelinesRepository'),
          this.timeZoneProvider
        );
        return repositories.pipelineFiltersRepository.loadOptions();
      }
    );
  }

  async listCodeAuthors(): Promise<string[]> {
    return traceOperation(
      'listCodeAuthors',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getEntityOwnership({ select: 'authors' });
      }
    );
  }

  async getChangeRequestSummary(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getSummary']>>> {
    return traceOperation(
      'getChangeRequestSummary',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        status: args.status,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        return service.getSummary(buildChangeRequestFiltersFromArgs(resolved));
      }
    );
  }

  async getChangeRequestThroughTime(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getThroughTime']>>> {
    return traceOperation(
      'getChangeRequestThroughTime',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        aggregateBy: args.aggregateBy,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        return service.getThroughTime(
          buildChangeRequestFiltersFromArgs(resolved),
          args.aggregateBy
        );
      }
    );
  }

  async getChangeRequestByAuthor(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getByAuthor']>>> {
    return traceOperation(
      'getChangeRequestByAuthor',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        top: args.top,
      },
      async () => {
        const service = this.createChangeRequestsService();
        return service.getByAuthor(buildChangeRequestFiltersFromArgs(args), args.top ?? 10);
      }
    );
  }

  async getChangeRequestReviewTime(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getReviewTime']>>> {
    return traceOperation(
      'getChangeRequestReviewTime',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        method: args.method,
        top: args.top,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        return service.getReviewTime(
          buildChangeRequestFiltersFromArgs(resolved),
          args.top ?? 10,
          args.method ?? 'average'
        );
      }
    );
  }

  async getChangeRequestOpenTime(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getOpenTimeBy']>>> {
    return traceOperation(
      'getChangeRequestOpenTime',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        aggregateBy: args.aggregateBy,
        method: args.method,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        return service.getOpenTimeBy(
          buildChangeRequestFiltersFromArgs(resolved),
          args.aggregateBy,
          args.method ?? 'average'
        );
      }
    );
  }

  async getChangeRequestComments(
    args: ChangeRequestMetricsArguments
  ): Promise<ChangeRequestCommentsResponse> {
    return traceOperation(
      'getChangeRequestComments',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        method: args.method,
        aggregateBy: args.aggregateBy,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        const filters = buildChangeRequestFiltersFromArgs(resolved);
        const method = args.method ?? 'average';

        if (args.aggregateBy) {
          const mode = args.aggregateBy.toLowerCase();
          return mode === 'month'
            ? service.getMetricsByMonth(filters, method)
            : service.getMetricsByWeek(filters, method);
        }

        return service.getMetrics(filters, method);
      }
    );
  }

  async getChangeRequestCommentsByAuthor(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getCommentsByAuthor']>>> {
    return traceOperation(
      'getChangeRequestCommentsByAuthor',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        top: args.top,
      },
      async () => {
        const service = this.createChangeRequestsService();
        return service.getCommentsByAuthor(buildChangeRequestFiltersFromArgs(args), args.top ?? 10);
      }
    );
  }

  async getChangeRequestFirstCommentTime(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getFirstCommentTime']>>> {
    return traceOperation(
      'getChangeRequestFirstCommentTime',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        method: args.method,
        top: args.top,
      },
      async () => {
        const service = this.createChangeRequestsService();
        return service.getFirstCommentTime(
          buildChangeRequestFiltersFromArgs(args),
          args.top ?? 10,
          args.method ?? 'average'
        );
      }
    );
  }

  async getChangeRequestDescriptionQuality(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getDescriptionQuality']>>> {
    return traceOperation(
      'getChangeRequestDescriptionQuality',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        top: args.top,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        return service.getDescriptionQuality(
          buildChangeRequestFiltersFromArgs(resolved),
          args.top ?? 10
        );
      }
    );
  }

  async getChangeRequestMetricsByMonth(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getMetricsByMonth']>>> {
    return traceOperation(
      'getChangeRequestMetricsByMonth',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        method: args.method,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        return service.getMetricsByMonth(
          buildChangeRequestFiltersFromArgs(resolved),
          args.method ?? 'average'
        );
      }
    );
  }

  async getChangeRequestMetricsByWeek(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<DefaultChangeRequestsService['getMetricsByWeek']>>> {
    return traceOperation(
      'getChangeRequestMetricsByWeek',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        method: args.method,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const service = this.createChangeRequestsService();
        return service.getMetricsByWeek(
          buildChangeRequestFiltersFromArgs(resolved),
          args.method ?? 'average'
        );
      }
    );
  }

  async detectTestFileReviewComments(
    args: ChangeRequestMetricsArguments
  ): Promise<Awaited<ReturnType<ChangeRequestsDetectorService['detectTestFileReviewComments']>>> {
    return traceOperation(
      'detectTestFileReviewComments',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        status: args.status,
        filter: args.filter,
      },
      async () => {
        const resolved = await this.resolveChangeRequestArgs(args);
        const repository = ChangeRequestFactory.create(
          this.configuration,
          createLogger(this.configuration, 'ChangeRequestsRepository'),
          this.timeZoneProvider
        );
        const service = new ChangeRequestsDetectorService(repository);

        return service.detectTestFileReviewComments(buildChangeRequestFiltersFromArgs(resolved));
      }
    );
  }

  async getPipelineDashboard(args: PipelineDashboardArguments): Promise<PipelineDashboard> {
    return traceOperation(
      'getPipelineDashboard',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        workflowPath: args.workflowPath,
        branch: args.branch,
        method: args.method,
        filter: args.filter,
        period: args.period,
      },
      async () => {
        const resolved = await this.resolvePipelineArgs(args);
        const pipelineArtifacts = PipelineFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PipelineDashboardRepository'),
          this.timeZoneProvider
        );
        const pipelineImpl = new PipelineImplementation(
          pipelineArtifacts.pipelineRepository,
          this.configuration.getDeploymentFrequencyTargets(),
          createLogger(this.configuration, 'PipelineDashboardImplementation'),
          this.timeZoneProvider
        );
        const dashboard = await pipelineImpl.dashboard(buildPipelineFiltersFromArgs(resolved));

        if (args.period && args.period !== 'day') {
          return {
            ...dashboard,
            runs_by: aggregateRunsByPeriod(
              dashboard.runs_by,
              (args.period as RunsByPeriod | undefined) ?? 'day'
            ),
          };
        }

        return dashboard;
      }
    );
  }

  async getCodePairingIndex(
    args: CodeHistoryArguments
  ): Promise<Awaited<ReturnType<PairingIndexService['getPairingIndex']>>> {
    return traceOperation(
      'getCodePairingIndex',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        minShared: args.minShared,
      },
      async () => {
        const pairingService = PairingFactory.create(
          this.configuration,
          createLogger(this.configuration, 'PairingService'),
          this.timeZoneProvider
        );
        return pairingService.getPairingIndex({
          startDate: args.startDate,
          endDate: args.endDate,
          minShared: args.minShared,
        });
      }
    );
  }

  async getCodeChurn(args: CodeHistoryArguments): Promise<CodeChurnResponse> {
    return traceOperation(
      'getCodeChurn',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
        authors: args.authors,
      },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );

        if (args.authors) {
          const codemaatService = new CodemaatService(codeRepository);
          const authors = parseCsvList(args.authors, 'authors');
          return {
            authorChurn: await codemaatService.getAuthorChurn({
              startDate: args.startDate,
              endDate: args.endDate,
              authors,
            }),
          };
        }

        return codeRepository.getCodeChurn(buildCodeChurnOptions(args));
      }
    );
  }

  async getCodeChurnHistory(
    args: CodeHistoryArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getCodeChurnHistory']>>> {
    return traceOperation(
      'getCodeChurnHistory',
      {
        project: this.configuration.githubRepository,
        startDate: args.startDate,
        endDate: args.endDate,
      },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getCodeChurnHistory(buildCodeChurnOptions(args));
      }
    );
  }

  async getCodeCoupling(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getFileCoupling']>>> {
    return traceOperation(
      'getCodeCoupling',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getFileCoupling({
          ...buildCodeEntityFilterOptions(args),
          sortBy: 'degree',
        });
      }
    );
  }

  async getCodeCouplingHistory(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getFileCouplingHistory']>>> {
    return traceOperation(
      'getCodeCouplingHistory',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getFileCouplingHistory({
          ...buildCodeEntityFilterOptions(args),
          sortBy: 'degree',
        });
      }
    );
  }

  async getCodeLayeredCoupling(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getLayeredCoupling']>>> {
    return traceOperation(
      'getCodeLayeredCoupling',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getLayeredCoupling({
          ...buildCodeEntityFilterOptions(args),
          sortBy: 'degree',
        });
      }
    );
  }

  async getCodeLayeredCouplingHistory(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getLayeredCouplingHistory']>>> {
    return traceOperation(
      'getCodeLayeredCouplingHistory',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getLayeredCouplingHistory({
          ...buildCodeEntityFilterOptions(args),
          sortBy: 'degree',
        });
      }
    );
  }

  async getCodeEntityChurn(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getEntityChurn']>>> {
    return traceOperation(
      'getCodeEntityChurn',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getEntityChurn(buildCodeEntityFilterOptions(args));
      }
    );
  }

  async getCodeEntityChurnHistory(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getEntityChurnHistory']>>> {
    return traceOperation(
      'getCodeEntityChurnHistory',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getEntityChurnHistory(buildCodeEntityFilterOptions(args));
      }
    );
  }

  async getCodeEntityEffort(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getEntityEffort']>>> {
    return traceOperation(
      'getCodeEntityEffort',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getEntityEffort(buildCodeEntityFilterOptions(args));
      }
    );
  }

  async getCodeEntityEffortHistory(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getEntityEffortHistory']>>> {
    return traceOperation(
      'getCodeEntityEffortHistory',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getEntityEffortHistory(buildCodeEntityFilterOptions(args));
      }
    );
  }

  async getCodeEntityOwnership(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getEntityOwnership']>>> {
    return traceOperation(
      'getCodeEntityOwnership',
      { project: this.configuration.githubRepository, entity: args.entity },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        const ownership = await codeRepository.getEntityOwnership(
          buildCodeEntityFilterOptions(args)
        );

        if (args.entity) {
          return ownership.filter((row) => row.entity.includes(args.entity!));
        }

        return ownership;
      }
    );
  }

  async getCodeEntityOwnershipHistory(
    args: CodeEntityArguments
  ): Promise<Awaited<ReturnType<CodeMetricsRepository['getEntityOwnershipHistory']>>> {
    return traceOperation(
      'getCodeEntityOwnershipHistory',
      { project: this.configuration.githubRepository },
      async () => {
        const codeRepository = CodemaatFactory.create(
          this.configuration,
          createLogger(this.configuration, 'CodeMetricsRepository')
        );
        return codeRepository.getEntityOwnershipHistory(buildCodeEntityFilterOptions(args));
      }
    );
  }

  async getSonarqubeComponentTree(
    args: SonarqubeComponentTreeArguments
  ): Promise<Awaited<ReturnType<SonarqubeRepository['loadComponentTree']>>> {
    return traceOperation(
      'getSonarqubeComponentTree',
      { project: this.configuration.githubRepository, component: args.component },
      async () => {
        const repository = SonarqubeFactory.create(
          this.configuration,
          createLogger(this.configuration, 'SonarqubeRepository')
        );
        return repository.loadComponentTree(buildSonarqubeComponentTreeOptions(args));
      }
    );
  }

  async getSonarqubeComponentTreeHistory(
    args: SonarqubeComponentTreeArguments
  ): Promise<Awaited<ReturnType<SonarqubeRepository['loadAllComponentTreeEntries']>>> {
    return traceOperation(
      'getSonarqubeComponentTreeHistory',
      { project: this.configuration.githubRepository, component: args.component },
      async () => {
        const repository = SonarqubeFactory.create(
          this.configuration,
          createLogger(this.configuration, 'SonarqubeRepository')
        );
        return repository.loadAllComponentTreeEntries(buildSonarqubeComponentTreeOptions(args));
      }
    );
  }

  async getSonarqubeMeasurements(): Promise<
    Awaited<ReturnType<SonarqubeRepository['loadMeasurements']>>
  > {
    return traceOperation(
      'getSonarqubeMeasurements',
      { project: this.configuration.githubRepository },
      async () => {
        const repository = SonarqubeFactory.create(
          this.configuration,
          createLogger(this.configuration, 'SonarqubeRepository')
        );
        return repository.loadMeasurements();
      }
    );
  }

  async getSonarqubeMeasurementsHistory(): Promise<
    Awaited<ReturnType<SonarqubeRepository['loadAllMeasurementEntries']>>
  > {
    return traceOperation(
      'getSonarqubeMeasurementsHistory',
      { project: this.configuration.githubRepository },
      async () => {
        const repository = SonarqubeFactory.create(
          this.configuration,
          createLogger(this.configuration, 'SonarqubeRepository')
        );
        return repository.loadAllMeasurementEntries();
      }
    );
  }

  async getArchitectureSummary(snapshotId?: string): Promise<ArchitectureSummaryResponse | null> {
    return traceOperation(
      'getArchitectureSummary',
      { project: this.configuration.githubRepository, snapshotId },
      async () => {
        const service = new ArchitectureService(
          this.configuration,
          createLogger(this.configuration, 'ArchitectureService')
        );
        const snapshot = await service.getSnapshot(snapshotId);
        if (!snapshot) {
          return null;
        }

        return {
          snapshotId: snapshot.snapshotId,
          generatedAt: snapshot.generatedAt,
          project: snapshot.project,
          branch: snapshot.branch,
          commitCount: snapshot.commitCount,
          views: snapshot.views.map((view) => ({
            level: view.level,
            title: view.title,
            nodes: view.nodes.length,
            edges: view.edges.length,
          })),
        };
      }
    );
  }

  async exportArchitectureView(
    args: ArchitectureViewArguments
  ): Promise<ExportArchitectureViewResponse | null> {
    return traceOperation(
      'exportArchitectureView',
      {
        project: this.configuration.githubRepository,
        level: args.level,
        snapshotId: args.snapshotId,
      },
      async () => {
        const service = new ArchitectureService(
          this.configuration,
          createLogger(this.configuration, 'ArchitectureService')
        );
        const level = (args.level || 'container') as ArchitectureViewLevel;
        const view = await service.getView(level, args.snapshotId, {
          ignorePatterns: args.ignorePatterns,
          includePatterns: args.includePatterns,
        });
        if (!view) {
          return null;
        }
        return {
          view,
          mermaid: viewToMermaid(view),
        };
      }
    );
  }

  async listSavedFilters(args?: SavedFilterListArguments): Promise<SavedFiltersResponse> {
    return traceOperation(
      'listSavedFilters',
      { project: this.configuration.githubRepository, section: args?.section },
      async () => {
        const baseDir = this.configuration.getBaseDirectory();
        const adapter = new FileSystemSavedFiltersAdapter(baseDir);
        const store = new SavedFiltersStore(adapter);
        const section = args?.section as DashboardSection | undefined;
        const filters = section ? await store.getBySection(section) : await store.getAll();
        const reports = await store.getReports();
        return {
          version: 1,
          filters,
          reports,
        };
      }
    );
  }

  async getSavedFilter(
    args: SavedFilterGetArguments
  ): Promise<Awaited<ReturnType<FilterResolver['showFilter']>>> {
    return traceOperation(
      'getSavedFilter',
      { project: this.configuration.githubRepository, name: args.name },
      async () => {
        const resolver = new FilterResolver();
        const entry = await resolver.showFilter(this.configuration, args.name);
        if (!entry) {
          return null;
        }
        return entry;
      }
    );
  }

  private createChangeRequestsService(): DefaultChangeRequestsService {
    const repository = ChangeRequestFactory.create(
      this.configuration,
      createLogger(this.configuration, 'ChangeRequestsRepository'),
      this.timeZoneProvider
    );
    return new DefaultChangeRequestsService(
      repository,
      this.timeZoneProvider,
      createLogger(this.configuration, 'ChangeRequestsService')
    );
  }

  private async resolveChangeRequestArgs(
    args: ChangeRequestMetricsArguments
  ): Promise<ChangeRequestMetricsArguments> {
    if (!args.filter) {
      return args;
    }

    const resolver = new FilterResolver();
    const merged = await resolver.resolveSavedFilterOptions(
      this.configuration,
      'change-requests',
      args as unknown as Record<string, unknown>
    );
    return merged as unknown as ChangeRequestMetricsArguments;
  }

  private async resolvePipelineArgs(
    args: PipelineDashboardArguments
  ): Promise<PipelineDashboardArguments> {
    if (!args.filter) {
      return args;
    }

    const resolver = new FilterResolver();
    const merged = await resolver.resolveSavedFilterOptions(
      this.configuration,
      'pipelines',
      args as unknown as Record<string, unknown>
    );
    return merged as unknown as PipelineDashboardArguments;
  }
}

export function viewToMermaid(view: {
  nodes: Array<{ id: string; name: string; technology?: string }>;
  edges: Array<{
    source: string;
    target: string;
    description?: string;
    kind?: string;
  }>;
}): string {
  const lines: string[] = ['flowchart LR'];

  for (const node of view.nodes) {
    const label = `${node.name}${node.technology ? `\\n${node.technology}` : ''}`;
    lines.push(`  ${sanitizeMermaidId(node.id)}["${label}"]`);
  }

  for (const edge of view.edges) {
    lines.push(
      `  ${sanitizeMermaidId(edge.source)} -->|${edge.description || edge.kind || ''}| ${sanitizeMermaidId(edge.target)}`
    );
  }

  return lines.join('\n');
}

function sanitizeMermaidId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_]/g, '_');
}

export function createMcpMetricsReader(options: MetricsReaderOptions = {}): McpMetricsReader {
  return new McpMetricsReader(options);
}
