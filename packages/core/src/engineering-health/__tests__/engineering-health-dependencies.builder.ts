import type { Commit } from '../../domain-types';
import { DefaultChangeRequestsService } from '../../domain/change-requests/services/change-requests-service';
import { CodemaatService } from '../../domain/code/codemaat/codemaat-service';
import type {
  AuthorChurnRecord,
  CodeMaatChurnOptions,
  CodeMaatEntityFilterOptions,
  CodeMetricsRepository,
  EntityChurnRecord,
  EntityEffortRecord,
  EntityOwnershipRecord,
} from '../../domain/code/codemaat/repositories/codemaat-metrics-repository';
import { PairingService } from '../../domain/code/pairing/pairing-service';
import { SonarQubeService } from '../../domain/code/sonarqube/sonarqube-service';
import { ArchitectureService } from '../../domain/architecture/architecture-service';
import { DeploymentFrequencyService } from '../../domain/pipelines/services/deployment-frequency-service';
import { PipelineImplementation } from '../../domain/pipelines/services/pipeline-implementation';
import { DefaultPipelinesService } from '../../domain/pipelines/services/pipelines-service';
import { TimeZoneProvider } from '../../infrastructure/timezone-provider';
import type {
  CodeChurnResult,
  CodeMaatCodeChurnEntry,
  CodeMaatEntityChurnEntry,
  CodeMaatEntityEffortEntry,
  CodeMaatEntityOwnershipEntry,
  CodeMaatFileCouplingEntry,
  CodeMaatLayeredCouplingEntry,
  FileCoupling,
} from '../../providers/codemaat/types';
import { SonarqubeRepository } from '../../providers/sonarqube/repositories/sonarqube-repository';
import type {
  SonarqubeComponentMeasure,
  SonarqubeComponentTreeMeasure,
  TimestampedStore,
} from '../../providers/sonarqube/types';
import { TestConfigurationBuilder } from '../../test/domain/configuration-builder';
import { MockLoggerBuilder } from '../../test/infrastructure/mock-logger-builder';
import {
  PipelinesRepositoryBuilder,
  ReadChangeRequestsRepositoryBuilder,
  RepositoryBuilder,
} from '../../test/repositories/repository-builders';
import type { EngineeringHealthDependencies } from '../dependencies';

class StubCodeMetricsRepository implements CodeMetricsRepository {
  constructor(private readonly ownershipRows: EntityOwnershipRecord[] = []) {}

  async getCodeChurn(_options?: CodeMaatChurnOptions): Promise<CodeChurnResult> {
    return { data: [] };
  }

  async getCodeChurnHistory(_options?: CodeMaatChurnOptions): Promise<CodeMaatCodeChurnEntry[]> {
    return [];
  }

  async getAuthorChurn(): Promise<AuthorChurnRecord[]> {
    return [];
  }

  async getFileCoupling(): Promise<FileCoupling[]> {
    return [];
  }

  async getFileCouplingHistory(): Promise<CodeMaatFileCouplingEntry[]> {
    return [];
  }

  async getLayeredCoupling(): Promise<FileCoupling[]> {
    return [];
  }

  async getLayeredCouplingHistory(): Promise<CodeMaatLayeredCouplingEntry[]> {
    return [];
  }

  async getEntityChurn(): Promise<EntityChurnRecord[]> {
    return [];
  }

  async getEntityChurnHistory(): Promise<CodeMaatEntityChurnEntry[]> {
    return [];
  }

  async getEntityEffort(): Promise<EntityEffortRecord[]> {
    return [];
  }

  async getEntityEffortHistory(): Promise<CodeMaatEntityEffortEntry[]> {
    return [];
  }

  getEntityOwnership(
    options: CodeMaatEntityFilterOptions & { select: 'authors' }
  ): Promise<string[]>;
  getEntityOwnership(options?: CodeMaatEntityFilterOptions): Promise<EntityOwnershipRecord[]>;
  async getEntityOwnership(
    options?: CodeMaatEntityFilterOptions
  ): Promise<EntityOwnershipRecord[] | string[]> {
    if (options?.select === 'authors') {
      return [];
    }
    return this.ownershipRows;
  }

  async getEntityOwnershipHistory(): Promise<CodeMaatEntityOwnershipEntry[]> {
    return [];
  }
}

function createSonarQubeService(logger: ReturnType<MockLoggerBuilder['build']>): SonarQubeService {
  const measuresRepository = new RepositoryBuilder<
    TimestampedStore<SonarqubeComponentMeasure>
  >().build();
  const componentTreeRepository = new RepositoryBuilder<
    TimestampedStore<SonarqubeComponentTreeMeasure[]>
  >().build();

  return new SonarQubeService(
    new SonarqubeRepository(measuresRepository, componentTreeRepository),
    logger
  );
}

export function buildCodemaatService(ownershipRows: EntityOwnershipRecord[] = []): CodemaatService {
  return new CodemaatService(new StubCodeMetricsRepository(ownershipRows));
}

export function buildEngineeringHealthDependencies(
  overrides: Partial<EngineeringHealthDependencies> = {}
): EngineeringHealthDependencies {
  const logger = new MockLoggerBuilder().build();
  const timeZoneProvider = new TimeZoneProvider('UTC');
  const pipelineRepository = new PipelinesRepositoryBuilder().build();
  const deploymentTargets = overrides.deploymentTargets ?? [];
  const configuration = new TestConfigurationBuilder().withBaseDirectory('/tmp').build();

  return {
    deploymentTargets,
    pipelinesService: new DefaultPipelinesService(
      pipelineRepository,
      configuration,
      logger,
      timeZoneProvider
    ),
    deploymentFrequencyService: new DeploymentFrequencyService(
      pipelineRepository,
      deploymentTargets,
      logger,
      timeZoneProvider
    ),
    pipelineImplementation: new PipelineImplementation(
      pipelineRepository,
      deploymentTargets,
      logger,
      timeZoneProvider
    ),
    changeRequestsService: new DefaultChangeRequestsService(
      new ReadChangeRequestsRepositoryBuilder().build(),
      timeZoneProvider,
      logger
    ),
    pairingService: new PairingService(
      new RepositoryBuilder<Commit>().build(),
      timeZoneProvider,
      logger
    ),
    codemaatService: buildCodemaatService(),
    sonarQubeService: createSonarQubeService(logger),
    architectureService: new ArchitectureService(configuration, logger),
    ...overrides,
  };
}
