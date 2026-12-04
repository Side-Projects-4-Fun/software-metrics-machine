import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IssuesDetectorService, type DetectionReport, type Issue } from '@smmachine/core';

const BDD_STYLE_DETECTORS = new Set(['bdd-style', 'issue-bdd-style']);

@ApiTags('Issue Detectors')
@Controller()
export class IssuesDetectorController {
  constructor(private readonly detectorService: IssuesDetectorService) {}

  @Get('/issues/detect')
  async detect(
    @Query('detector') detector?: string,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
    @Query('status') status?: string,
    @Query('labels') labels?: string
  ): Promise<DetectionReport<Issue>> {
    const requestedDetector = detector ?? 'bdd-style';

    if (!BDD_STYLE_DETECTORS.has(requestedDetector)) {
      throw new BadRequestException(
        `Unknown detector "${requestedDetector}". Supported: bdd-style.`
      );
    }

    return this.detectorService.detectBddStyle({
      startDate,
      endDate,
      status,
      labels: labels ? this.parseLabels(labels) : undefined,
    });
  }

  private parseLabels(value: string): string[] {
    return value
      .split(',')
      .map((label) => label.trim())
      .filter((label) => label.length > 0);
  }
}
