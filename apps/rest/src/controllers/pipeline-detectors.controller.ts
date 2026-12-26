import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  PipelinesDetectorService,
  resolveDetectorId,
  type DetectionReport,
  type IntegrationTestExecutionsTarget,
  type TestStepStats,
  type TestSuiteContinuityTarget,
  type TestSuiteDuration,
} from '@smmachine/core';

const SUPPORTED_DETECTORS =
  'flaky-tests, test-failure-rate, test-suite-duration, test-suite-continuity, integration-test-executions';

@ApiTags('Pipeline Detectors')
@Controller()
export class PipelineDetectorsController {
  constructor(private readonly detectorService: PipelinesDetectorService) {}

  @Get('/pipelines/detect')
  async detect(
    @Query('detector') detector?: string,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
    @Query('min_runs') minRuns?: string,
    @Query('min_failure_rate') minFailureRate?: string,
    @Query('event') event?: string,
    @Query('min_coverage') minCoverage?: string
  ): Promise<
    | DetectionReport<TestStepStats>
    | DetectionReport<TestSuiteDuration>
    | DetectionReport<TestSuiteContinuityTarget>
    | DetectionReport<IntegrationTestExecutionsTarget>
  > {
    const requestedDetector = detector ?? 'flaky-tests';
    const detectorId = resolveDetectorId(requestedDetector);

    if (!detectorId) {
      throw new BadRequestException(
        `Unknown detector "${requestedDetector}". Supported: ${SUPPORTED_DETECTORS}.`
      );
    }

    const minRunsValue = this.parseNumber(minRuns);

    switch (detectorId) {
      case 'pl-flaky-tests':
        return this.detectorService.detectFlakyTests({
          startDate,
          endDate,
          event,
          minRuns: minRunsValue,
        });
      case 'pl-test-failure-rate':
        return this.detectorService.detectTestFailureRate({
          startDate,
          endDate,
          event,
          minRuns: minRunsValue,
          minFailureRate: this.parseNumber(minFailureRate),
        });
      case 'pl-test-suite-duration':
        return this.detectorService.detectTestSuiteDuration({
          startDate,
          endDate,
          event,
          minRuns: minRunsValue,
        });
      case 'pl-test-suite-continuity':
        return this.detectorService.detectTestSuiteContinuity({
          startDate,
          endDate,
          event,
          minCoverage: this.parseNumber(minCoverage),
        });
      case 'pl-integration-test-executions':
        return this.detectorService.detectIntegrationTestExecutions({
          startDate,
          endDate,
          event,
        });
      default:
        throw new BadRequestException(
          `Detector "${requestedDetector}" is not a pipeline detector. Supported: ${SUPPORTED_DETECTORS}.`
        );
    }
  }

  private parseNumber(value?: string): number | undefined {
    if (value === undefined) {
      return undefined;
    }

    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
