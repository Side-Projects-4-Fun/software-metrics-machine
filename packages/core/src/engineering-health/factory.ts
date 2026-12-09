import type { Logger } from '@smmachine/utils';
import type { EnvironmentConfiguration } from '../infrastructure';
import { TimeZoneProvider } from '../infrastructure';
import { PipelineFactory } from '../domain/pipelines/factories';
import { DefaultPipelinesService } from '../domain/pipelines/services/pipelines-service';
import { DeploymentFrequencyService } from '../domain/pipelines/services/deployment-frequency-service';
import { PipelineImplementation } from '../domain/pipelines/services/pipeline-implementation';
import { ChangeRequestFactory } from '../domain/change-requests/factories';
import { DefaultChangeRequestsService } from '../domain/change-requests/services/change-requests-service';
import { PairingFactory } from '../domain/code/pairing/pairing-factory';
import { CodemaatFactory } from '../domain/code/codemaat/codemaat-factory';
import { CodemaatService } from '../domain/code/codemaat/codemaat-service';
import { SonarqubeFactory } from '../domain/code/sonarqube/sonarqube-factory';
import { SonarQubeService } from '../domain/code/sonarqube/sonarqube-service';
import { ArchitectureService } from '../domain/architecture/architecture-service';
import type { EngineeringHealthDependencies } from './dependencies';
import { EngineeringHealthOrchestrator } from './orchestrator';
import { createDefaultEngineeringHealthRegistry } from './registry';

export function createEngineeringHealthDependencies(
  configuration: EnvironmentConfiguration,
  logger: Logger,
  timeZoneProvider: TimeZoneProvider
): EngineeringHealthDependencies {
  const pipelineArtifacts = PipelineFactory.create(configuration, logger, timeZoneProvider);
  const deploymentTargets = configuration.getDeploymentFrequencyTargets();

  const pipelinesService = new DefaultPipelinesService(
    pipelineArtifacts.pipelineRepository,
    configuration,
    logger,
    timeZoneProvider
  );

  const deploymentFrequencyService = new DeploymentFrequencyService(
    pipelineArtifacts.pipelineRepository,
    deploymentTargets,
    logger,
    timeZoneProvider
  );

  const pipelineImplementation = new PipelineImplementation(
    pipelineArtifacts.pipelineRepository,
    deploymentTargets,
    logger,
    timeZoneProvider
  );

  const changeRequestsRepository = ChangeRequestFactory.create(
    configuration,
    logger,
    timeZoneProvider
  );
  const changeRequestsService = new DefaultChangeRequestsService(
    changeRequestsRepository,
    timeZoneProvider,
    logger
  );
  const pairingService = PairingFactory.create(configuration, logger, timeZoneProvider);

  const codemaatRepository = CodemaatFactory.create(configuration, logger);
  const codemaatService = new CodemaatService(codemaatRepository);

  const sonarqubeRepository = SonarqubeFactory.create(configuration, logger);
  const sonarQubeService = new SonarQubeService(sonarqubeRepository, logger);

  const architectureService = new ArchitectureService(configuration, logger);

  return {
    deploymentTargets,
    pipelinesService,
    deploymentFrequencyService,
    pipelineImplementation,
    changeRequestsService,
    pairingService,
    codemaatService,
    sonarQubeService,
    architectureService,
  };
}

export function createEngineeringHealthOrchestrator(
  configuration: EnvironmentConfiguration,
  logger: Logger,
  timeZoneProvider: TimeZoneProvider = new TimeZoneProvider('UTC')
): EngineeringHealthOrchestrator {
  const dependencies = createEngineeringHealthDependencies(configuration, logger, timeZoneProvider);
  const registry = createDefaultEngineeringHealthRegistry(dependencies);
  return new EngineeringHealthOrchestrator(registry);
}
