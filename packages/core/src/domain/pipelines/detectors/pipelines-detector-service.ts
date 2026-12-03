import type { Configuration } from '../../../infrastructure';
import type { DetectionReport } from '../../../detectors';
import type { PipelinesRepository } from '../repositories';
import { FlakyTestDetector } from './flaky-test-detector';
import type { FlakyTestInput, FlakyTestStep, TestTarget } from './flaky-test-detector';

export interface FlakyTestDetectionOptions {
  startDate?: string;
  endDate?: string;
  minRuns?: number;
}

export class PipelinesDetectorService {
  private readonly flakyTestDetector: FlakyTestDetector;

  constructor(
    private readonly pipelineRepository: PipelinesRepository,
    private readonly configuration: Configuration,
    flakyTestDetector: FlakyTestDetector = new FlakyTestDetector()
  ) {
    this.flakyTestDetector = flakyTestDetector;
  }

  async detectFlakyTests(
    options: FlakyTestDetectionOptions = {}
  ): Promise<DetectionReport<FlakyTestStep>> {
    const runs = await this.pipelineRepository.loadPipelines({
      includeJobs: true,
      startDate: options.startDate,
      endDate: options.endDate,
    });

    const input: FlakyTestInput = {
      targets: this.resolveTargets(),
      runs,
      minRuns: options.minRuns,
      startDate: options.startDate,
      endDate: options.endDate,
    };

    return this.flakyTestDetector.detect(input);
  }

  private resolveTargets(): TestTarget[] {
    return this.configuration.getTestTargets().map((target) => ({
      pipeline: target.pipeline,
      job: target.job,
    }));
  }
}
