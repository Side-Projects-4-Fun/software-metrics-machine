import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  PipelinesDetectorService,
  type DetectionReport,
  type FlakyTestStep,
} from '@smmachine/core';

const FLAKY_TESTS_DETECTORS = new Set(['flaky-tests', 'pl-flaky-tests']);

@ApiTags('Pipeline Detectors')
@Controller()
export class PipelineDetectorsController {
  constructor(private readonly detectorService: PipelinesDetectorService) {}

  @Get('/pipelines/detect')
  async detect(
    @Query('detector') detector?: string,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
    @Query('min_runs') minRuns?: string
  ): Promise<DetectionReport<FlakyTestStep>> {
    const requestedDetector = detector ?? 'flaky-tests';

    if (!FLAKY_TESTS_DETECTORS.has(requestedDetector)) {
      throw new BadRequestException(
        `Unknown detector "${requestedDetector}". Supported: flaky-tests.`
      );
    }

    return this.detectorService.detectFlakyTests({
      startDate,
      endDate,
      minRuns: this.parseMinRuns(minRuns),
    });
  }

  private parseMinRuns(value?: string): number | undefined {
    if (value === undefined) {
      return undefined;
    }

    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
