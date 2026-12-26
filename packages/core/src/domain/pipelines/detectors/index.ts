import type { EnvironmentConfiguration } from '../../../infrastructure';
import type { PipelinesRepository } from '../repositories';
import { PipelinesDetectorService } from './pipelines-detector-service';

export * from './test-steps';
export * from './flaky-test-detector';
export * from './integration-test-executions-detector';
export * from './test-failure-rate-detector';
export * from './test-suite-duration-detector';
export * from './test-suite-continuity-detector';
export * from './pipelines-detector-service';

export function createPipelinesDetectors(
  pipelineRepository: PipelinesRepository,
  configuration: EnvironmentConfiguration
): PipelinesDetectorService {
  return new PipelinesDetectorService(pipelineRepository, configuration);
}
