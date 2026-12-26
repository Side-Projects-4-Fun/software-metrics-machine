import type { EnvironmentConfiguration } from '../../../infrastructure';
import type { DetectionReport } from '../../../detectors';
import type { PipelineRun } from '../pipeline-types';
import type { PipelinesRepository } from '../repositories';
import { FlakyTestDetector } from './flaky-test-detector';
import type { FlakyTestInput, FlakyTestStep } from './flaky-test-detector';
import { IntegrationTestExecutionsDetector } from './integration-test-executions-detector';
import type {
  IntegrationTestExecutionsInput,
  IntegrationTestExecutionsTarget,
} from './integration-test-executions-detector';
import { TestFailureRateDetector } from './test-failure-rate-detector';
import type { TestFailureRateInput, TestFailureRateStep } from './test-failure-rate-detector';
import { TestSuiteDurationDetector } from './test-suite-duration-detector';
import type { TestSuiteDuration, TestSuiteDurationInput } from './test-suite-duration-detector';
import { TestSuiteContinuityDetector } from './test-suite-continuity-detector';
import type {
  TestSuiteContinuityInput,
  TestSuiteContinuityTarget,
} from './test-suite-continuity-detector';
import type { TestTarget } from './test-steps';

export interface FlakyTestDetectionOptions {
  startDate?: string;
  endDate?: string;
  event?: string;
  minRuns?: number;
}

export interface TestFailureRateDetectionOptions extends FlakyTestDetectionOptions {
  minFailureRate?: number;
}

export interface TestSuiteContinuityDetectionOptions extends FlakyTestDetectionOptions {
  minCoverage?: number;
}

export class PipelinesDetectorService {
  private readonly flakyTestDetector = new FlakyTestDetector();
  private readonly integrationTestExecutionsDetector = new IntegrationTestExecutionsDetector();
  private readonly testFailureRateDetector = new TestFailureRateDetector();
  private readonly testSuiteDurationDetector = new TestSuiteDurationDetector();
  private readonly testSuiteContinuityDetector = new TestSuiteContinuityDetector();

  constructor(
    private readonly pipelineRepository: PipelinesRepository,
    private readonly configuration: EnvironmentConfiguration
  ) {}

  async detectFlakyTests(
    options: FlakyTestDetectionOptions = {}
  ): Promise<DetectionReport<FlakyTestStep>> {
    const input: FlakyTestInput = {
      targets: this.resolveTargets(),
      runs: await this.loadRuns(options),
      minRuns: options.minRuns,
      startDate: options.startDate,
      endDate: options.endDate,
    };

    return this.flakyTestDetector.detect(input);
  }

  async detectTestFailureRate(
    options: TestFailureRateDetectionOptions = {}
  ): Promise<DetectionReport<TestFailureRateStep>> {
    const input: TestFailureRateInput = {
      targets: this.resolveTargets(),
      runs: await this.loadRuns(options),
      minRuns: options.minRuns,
      minFailureRate: options.minFailureRate,
      startDate: options.startDate,
      endDate: options.endDate,
    };

    return this.testFailureRateDetector.detect(input);
  }

  async detectTestSuiteDuration(
    options: FlakyTestDetectionOptions = {}
  ): Promise<DetectionReport<TestSuiteDuration>> {
    const input: TestSuiteDurationInput = {
      targets: this.resolveTargets(),
      runs: await this.loadRuns(options),
      minRuns: options.minRuns,
      startDate: options.startDate,
      endDate: options.endDate,
    };

    return this.testSuiteDurationDetector.detect(input);
  }

  async detectTestSuiteContinuity(
    options: TestSuiteContinuityDetectionOptions = {}
  ): Promise<DetectionReport<TestSuiteContinuityTarget>> {
    const input: TestSuiteContinuityInput = {
      targets: this.resolveTargets(),
      runs: await this.loadRuns(options),
      minCoverage: options.minCoverage,
      startDate: options.startDate,
      endDate: options.endDate,
    };

    return this.testSuiteContinuityDetector.detect(input);
  }

  async detectIntegrationTestExecutions(
    options: FlakyTestDetectionOptions = {}
  ): Promise<DetectionReport<IntegrationTestExecutionsTarget>> {
    const input: IntegrationTestExecutionsInput = {
      targets: this.resolveTargets(),
      runs: await this.loadRuns(options),
      startDate: options.startDate,
      endDate: options.endDate,
    };

    return this.integrationTestExecutionsDetector.detect(input);
  }

  private async loadRuns(options: FlakyTestDetectionOptions): Promise<PipelineRun[]> {
    return this.pipelineRepository.loadPipelines({
      includeJobs: true,
      startDate: options.startDate,
      endDate: options.endDate,
      event: options.event,
    });
  }

  private resolveTargets(): TestTarget[] {
    return this.configuration.getTestTargets().map((target) => ({
      pipeline: target.pipeline,
      job: target.job,
      kind: target.kind,
    }));
  }
}
