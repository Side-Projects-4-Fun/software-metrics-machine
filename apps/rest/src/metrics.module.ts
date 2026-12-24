import { Module, MiddlewareConsumer, NestModule, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { MetricsController } from './metrics.controller';
import { CodeController } from './controllers/code.controller';
import { CodeDetectorsController } from './controllers/code-detectors.controller';
import { PipelinesController } from './controllers/pipelines.controller';
import { PipelineDetectorsController } from './controllers/pipeline-detectors.controller';
import { IssuesDetectorController } from './controllers/issues-detectors.controller';
import { ChangeRequestsController } from './controllers/change-requests.controller';
import { ChangeRequestsDetectorController } from './controllers/change-requests-detectors.controller';
import { ConfigurationController } from './controllers/configuration.controller';
import { ProjectsController } from './controllers/projects.controller';
import { SonarqubeController } from './controllers/sonarqube.controller';
import { ArchitectureController } from './controllers/architecture.controller';
import { PipelineDashboardController } from './controllers/pipeline-dashboard.controller';
import { LoggingMiddleware } from './middleware/logging.middleware';
import {
  ChangeRequestsRepository,
  ChangeRequestFiltersRepository,
  PipelinesRepository,
  PipelineFiltersRepository,
  CachedIssuesRepository,
  IssuesDetectorService,
  CommitTicketLinkageFactory,
  CommitTicketLinkageService,
  HttpSonarqubeMeasuresClient,
  GitCommitTraverser,
  FileConfigurationRepository,
  EnvironmentConfiguration,
  DefaultPipelinesService,
  PipelinesDetectorService,
  DefaultChangeRequestsService,
  ChangeRequestFactory,
  ChangeRequestsDetectorService,
  SonarQubeService,
  SonarqubeRepository,
  SonarqubeFactory,
  PairingFactory,
  BigOService,
  OneToOneTestFilesService,
  TestSmellsFactory,
  TestSmellsService,
  ArchitectureService,
  PipelineFactory,
  PipelineImplementation,
  CodemaatFactory,
  CodeMetricsRepository,
  IssuesFactory,
  createEngineeringHealthOrchestrator,
} from '@smmachine/core';
import { PairingService } from '@smmachine/core/domain/code/pairing/pairing-service';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';
import { Logger } from '@smmachine/utils';
import { DeploymentFrequencyService } from '@smmachine/core/domain/pipelines/services/deployment-frequency-service';
import { DoraController } from './controllers/dora.controller';
import { EngineeringHealthController } from './controllers/engineering-health.controller';
import { FiltersController } from './controllers/filters.controller';
import { PipelineEvaluationController } from './controllers/pipeline-evaluation.controller';
import { ChangeRequestEvaluationController } from './controllers/change-request-evaluation.controller';
import { CodeEvaluationController } from './controllers/code-evaluation.controller';
import { ArchitectureEvaluationController } from './controllers/architecture-evaluation.controller';
import { SonarqubeEvaluationController } from './controllers/sonarqube-evaluation.controller';
import { VersionController } from './controllers/version.controller';
import { MetricsCatalogController } from './controllers/metrics-catalog.controller';

function createLogger(config: EnvironmentConfiguration, name: string): Logger {
  return new Logger(name, {
    level: config.loggingLevel,
    filePath: config.getLogPath(),
    storeLogs: config.storeLogs,
  });
}

function createRequestTimeZoneProvider(
  config: EnvironmentConfiguration,
  req: Record<string, unknown>
): TimeZoneProvider {
  const request = req as { query?: { timezone?: string } };
  const requestTimezone = request.query?.timezone;
  const timezone = requestTimezone || config.timezone || 'UTC';

  try {
    return new TimeZoneProvider(timezone);
  } catch {
    return new TimeZoneProvider(config.timezone || 'UTC');
  }
}

@Module({
  controllers: [
    MetricsController,
    CodeController,
    CodeDetectorsController,
    PipelinesController,
    PipelineDetectorsController,
    IssuesDetectorController,
    ChangeRequestsController,
    ChangeRequestsDetectorController,
    ConfigurationController,
    ProjectsController,
    SonarqubeController,
    ArchitectureController,
    PipelineDashboardController,
    DoraController,
    EngineeringHealthController,
    FiltersController,
    PipelineEvaluationController,
    ChangeRequestEvaluationController,
    CodeEvaluationController,
    ArchitectureEvaluationController,
    SonarqubeEvaluationController,
    VersionController,
    MetricsCatalogController,
  ],
  providers: [
    {
      provide: FileConfigurationRepository,
      useFactory: (): FileConfigurationRepository =>
        new FileConfigurationRepository(
          process.env,
          undefined,
          new Logger('ConfigurationRepository')
        ),
    },

    {
      provide: EnvironmentConfiguration,
      scope: Scope.REQUEST,
      useFactory: (
        configRepo: FileConfigurationRepository,
        req: Record<string, unknown>
      ): EnvironmentConfiguration => {
        const request = req as { query?: { project?: string }; url?: string };
        const projectName = request.query?.project as string | undefined;
        if (projectName) {
          const projectConfig = configRepo.getProjectByName(projectName);
          if (projectConfig) {
            return configRepo.fromProjectConfig(projectConfig);
          }
        }

        return configRepo.getActiveConfiguration();
      },
      inject: [FileConfigurationRepository, REQUEST],
    },
    {
      provide: TimeZoneProvider,
      scope: Scope.REQUEST,
      useFactory: (
        config: EnvironmentConfiguration,
        req: Record<string, unknown>
      ): TimeZoneProvider => createRequestTimeZoneProvider(config, req),
      inject: [EnvironmentConfiguration, REQUEST],
    },

    {
      provide: CachedIssuesRepository,
      useFactory: (
        config: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): CachedIssuesRepository =>
        IssuesFactory.create(config, createLogger(config, 'IssuesRepository'), timeZoneProvider)
          .issuesRepository,
      inject: [EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: IssuesDetectorService,
      useFactory: (issuesRepository: CachedIssuesRepository): IssuesDetectorService =>
        new IssuesDetectorService(issuesRepository),
      inject: [CachedIssuesRepository],
    },
    {
      provide: CommitTicketLinkageService,
      useFactory: (config: EnvironmentConfiguration): CommitTicketLinkageService =>
        CommitTicketLinkageFactory.create(
          config,
          createLogger(config, 'CommitTicketLinkageService')
        ),
      inject: [EnvironmentConfiguration],
    },

    {
      provide: HttpSonarqubeMeasuresClient,
      useFactory: (config: EnvironmentConfiguration): HttpSonarqubeMeasuresClient =>
        new HttpSonarqubeMeasuresClient(
          config.sonarUrl || '',
          config.sonarToken || '',
          config.sonarProject || '',
          createLogger(config, 'SonarqubeMeasuresClient')
        ),
      inject: [EnvironmentConfiguration],
    },

    {
      provide: GitCommitTraverser,
      useFactory: (config: EnvironmentConfiguration): GitCommitTraverser =>
        new GitCommitTraverser(
          config.gitRepositoryLocation || '.',
          createLogger(config, 'CommitTraverser')
        ),
      inject: [EnvironmentConfiguration],
    },

    {
      provide: ChangeRequestsRepository,
      useFactory: (
        config: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): ReturnType<typeof ChangeRequestFactory.create> => {
        return ChangeRequestFactory.create(
          config,
          createLogger(config, 'ChangeRequestsRepository'),
          timeZoneProvider
        );
      },
      inject: [EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: ChangeRequestsDetectorService,
      useFactory: (
        repository: ReturnType<typeof ChangeRequestFactory.create>
      ): ChangeRequestsDetectorService => new ChangeRequestsDetectorService(repository),
      inject: [ChangeRequestsRepository],
    },
    {
      provide: ChangeRequestFiltersRepository,
      useFactory: (
        config: EnvironmentConfiguration
      ): ReturnType<typeof ChangeRequestFactory.createFilters> => {
        return ChangeRequestFactory.createFilters(
          config,
          createLogger(config, 'ChangeRequestFiltersRepository')
        );
      },
      inject: [EnvironmentConfiguration],
    },
    {
      provide: 'PipelinesRepository',
      useFactory: (
        config: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): PipelinesRepository => {
        return PipelineFactory.create(
          config,
          createLogger(config, 'PipelinesRepository'),
          timeZoneProvider
        ).pipelineRepository;
      },
      inject: [EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: 'PipelineFiltersRepository',
      useFactory: (
        config: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): PipelineFiltersRepository => {
        return PipelineFactory.create(
          config,
          createLogger(config, 'PipelineFiltersRepository'),
          timeZoneProvider
        ).pipelineFiltersRepository;
      },
      inject: [EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: DefaultPipelinesService,
      useFactory: (
        pipelineRepository: PipelinesRepository,
        configuration: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): DefaultPipelinesService => {
        return new DefaultPipelinesService(
          pipelineRepository,
          configuration,
          createLogger(configuration, 'PipelinesService'),
          timeZoneProvider
        );
      },
      inject: ['PipelinesRepository', EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: PipelinesDetectorService,
      useFactory: (
        pipelineRepository: PipelinesRepository,
        configuration: EnvironmentConfiguration
      ): PipelinesDetectorService => {
        return new PipelinesDetectorService(pipelineRepository, configuration);
      },
      inject: ['PipelinesRepository', EnvironmentConfiguration],
    },
    {
      provide: PipelineImplementation,
      scope: Scope.REQUEST,
      useFactory: async (
        pipelineRepository: PipelinesRepository,
        configuration: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): Promise<PipelineImplementation> => {
        return new PipelineImplementation(
          pipelineRepository,
          configuration.getDeploymentFrequencyTargets(),
          createLogger(configuration, 'PipelineImplementation'),
          timeZoneProvider
        );
      },
      inject: ['PipelinesRepository', EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: 'CodeMetricsRepository',
      useFactory: (config: EnvironmentConfiguration): CodeMetricsRepository => {
        return CodemaatFactory.create(config, createLogger(config, 'CodeMetricsRepository'));
      },
      inject: [EnvironmentConfiguration],
    },
    {
      provide: SonarqubeRepository,
      useFactory: (config: EnvironmentConfiguration): SonarqubeRepository => {
        const repo = SonarqubeFactory.create(config, createLogger(config, 'SonarqubeRepository'));
        return repo;
      },
      inject: [EnvironmentConfiguration],
    },
    {
      provide: DefaultChangeRequestsService,
      useFactory: (
        changeRequestsRepository: ChangeRequestsRepository,
        config: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): DefaultChangeRequestsService => {
        return new DefaultChangeRequestsService(
          changeRequestsRepository,
          timeZoneProvider,
          createLogger(config, 'ChangeRequestsService')
        );
      },
      inject: [ChangeRequestsRepository, EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: SonarQubeService,
      useFactory: (
        sonarqubeRepository: SonarqubeRepository,
        config: EnvironmentConfiguration
      ): SonarQubeService => {
        return new SonarQubeService(sonarqubeRepository, createLogger(config, 'SonarQubeService'));
      },
      inject: [SonarqubeRepository, EnvironmentConfiguration],
    },
    {
      provide: PairingService,
      useFactory: (
        config: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): PairingService => {
        return PairingFactory.create(
          config,
          createLogger(config, 'PairingService'),
          timeZoneProvider
        );
      },
      inject: [EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: BigOService,
      useFactory: (config: EnvironmentConfiguration): BigOService => {
        return new BigOService(config);
      },
      inject: [EnvironmentConfiguration],
    },
    {
      provide: TestSmellsService,
      useFactory: (config: EnvironmentConfiguration): TestSmellsService => {
        return TestSmellsFactory.createService(config, createLogger(config, 'TestSmellsService'));
      },
      inject: [EnvironmentConfiguration],
    },
    {
      provide: OneToOneTestFilesService,
      useFactory: (config: EnvironmentConfiguration): OneToOneTestFilesService => {
        return new OneToOneTestFilesService(config);
      },
      inject: [EnvironmentConfiguration],
    },
    {
      provide: 'EngineeringHealthOrchestrator',
      scope: Scope.REQUEST,
      useFactory: (
        configuration: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): ReturnType<typeof createEngineeringHealthOrchestrator> => {
        return createEngineeringHealthOrchestrator(
          configuration,
          createLogger(configuration, 'EngineeringHealthOrchestrator'),
          timeZoneProvider
        );
      },
      inject: [EnvironmentConfiguration, TimeZoneProvider],
    },
    {
      provide: ArchitectureService,
      scope: Scope.REQUEST,
      useFactory: (config: EnvironmentConfiguration): ArchitectureService => {
        return new ArchitectureService(config, createLogger(config, 'ArchitectureService'));
      },
      inject: [EnvironmentConfiguration],
    },
    {
      provide: DeploymentFrequencyService,
      useFactory: (
        pipelineRepository: PipelinesRepository,
        config: EnvironmentConfiguration,
        timeZoneProvider: TimeZoneProvider
      ): DeploymentFrequencyService => {
        return new DeploymentFrequencyService(
          pipelineRepository,
          config.getDeploymentFrequencyTargets(),
          createLogger(config, 'DeploymentFrequencyService'),
          timeZoneProvider
        );
      },
      inject: ['PipelinesRepository', EnvironmentConfiguration, TimeZoneProvider],
    },
  ],
  exports: [EnvironmentConfiguration, FileConfigurationRepository],
})
export class MetricsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
