import type { Configuration } from '../../../infrastructure';
import type { PipelinesRepository } from '../repositories';
import { PipelinesDetectorService } from './pipelines-detector-service';

export * from './flaky-test-detector';
export * from './pipelines-detector-service';

export function createPipelinesDetectors(
  pipelineRepository: PipelinesRepository,
  configuration: Configuration
): PipelinesDetectorService {
  return new PipelinesDetectorService(pipelineRepository, configuration);
}
