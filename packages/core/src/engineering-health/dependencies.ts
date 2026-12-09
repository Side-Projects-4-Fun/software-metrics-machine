import type { ArchitectureService } from '../domain/architecture';
import type { CodemaatService, PairingIndexService, SonarQubeService } from '../domain/code';
import type {
  DeploymentFrequencyTarget,
  PipelinesService,
  PipelineImplementation,
} from '../domain/pipelines';
import type { DeploymentFrequencyService } from '../domain/pipelines/services/deployment-frequency-service';
import type { ChangeRequestsService } from '../domain/change-requests';

export interface EngineeringHealthDependencies {
  deploymentTargets: DeploymentFrequencyTarget[];
  pipelinesService: PipelinesService;
  deploymentFrequencyService: DeploymentFrequencyService;
  pipelineImplementation: PipelineImplementation;
  changeRequestsService: ChangeRequestsService;
  pairingService: PairingIndexService;
  codemaatService: CodemaatService;
  sonarQubeService: SonarQubeService;
  architectureService: ArchitectureService;
}
