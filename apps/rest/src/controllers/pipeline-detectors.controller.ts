import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  PipelinesDetectorService,
  type DetectionReport,
  type TestStepStats,
} from '@smmachine/core';

const FLAKY_TESTS_DETECTORS = new Set(['flaky-tests', 'pl-flaky-tests']);
const FAILURE_RATE_DETECTORS = new Set(['test-failure-rate', 'pl-test-failure-rate']);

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
    @Query('min_failure_rate') minFailureRate?: string
  ): Promise<DetectionReport<TestStepStats>> {
    const requestedDetector = detector ?? 'flaky-tests';

    if (FLAKY_TESTS_DETECTORS.has(requestedDetector)) {
      return this.detectorService.detectFlakyTests({
        startDate,
        endDate,
        minRuns: this.parseNumber(minRuns),
      });
    }

    if (FAILURE_RATE_DETECTORS.has(requestedDetector)) {
      return this.detectorService.detectTestFailureRate({
        startDate,
        endDate,
        minRuns: this.parseNumber(minRuns),
        minFailureRate: this.parseNumber(minFailureRate),
      });
    }

    throw new BadRequestException(
      `Unknown detector "${requestedDetector}". Supported: flaky-tests, test-failure-rate.`
    );
  }

  private parseNumber(value?: string): number | undefined {
    if (value === undefined) {
      return undefined;
    }

    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
