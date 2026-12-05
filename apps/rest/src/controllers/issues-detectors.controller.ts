import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  IssuesDetectorService,
  resolveDetectorId,
  type DetectionReport,
  type Issue,
  type IssueAuthorProportion,
} from '@smmachine/core';

const SUPPORTED_DETECTORS = 'bdd-style, author-proportion';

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
  ): Promise<DetectionReport<Issue> | DetectionReport<IssueAuthorProportion>> {
    const requestedDetector = detector ?? 'bdd-style';
    const detectorId = resolveDetectorId(requestedDetector);

    if (!detectorId) {
      throw new BadRequestException(
        `Unknown detector "${requestedDetector}". Supported: ${SUPPORTED_DETECTORS}.`
      );
    }

    const filters = {
      startDate,
      endDate,
      status,
      labels: labels ? this.parseLabels(labels) : undefined,
    };

    switch (detectorId) {
      case 'issue-bdd-style':
        return this.detectorService.detectBddStyle(filters);
      case 'issue-author-proportion':
        return this.detectorService.detectAuthorProportion(filters);
      default:
        throw new BadRequestException(
          `Detector "${requestedDetector}" is not an issue detector. Supported: ${SUPPORTED_DETECTORS}.`
        );
    }
  }

  private parseLabels(value: string): string[] {
    return value
      .split(',')
      .map((label) => label.trim())
      .filter((label) => label.length > 0);
  }
}
