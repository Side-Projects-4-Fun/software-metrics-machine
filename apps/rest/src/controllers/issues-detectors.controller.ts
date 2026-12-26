import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CommitTicketLinkageService,
  IssuesDetectorService,
  resolveDetectorId,
  type CommitTicketReference,
  type DetectionReport,
  type Issue,
  type IssueAuthorProportion,
} from '@smmachine/core';

const SUPPORTED_DETECTORS =
  'bdd-style, author-proportion, spike-proportion, bug-ratio, scope-updates, commit-ticket-linkage';

@ApiTags('Issue Detectors')
@Controller()
export class IssuesDetectorController {
  constructor(
    private readonly detectorService: IssuesDetectorService,
    private readonly commitTicketLinkageService: CommitTicketLinkageService
  ) {}

  @Get('/issues/detect')
  async detect(
    @Query('detector') detector?: string,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
    @Query('status') status?: string,
    @Query('labels') labels?: string
  ): Promise<
    | DetectionReport<Issue>
    | DetectionReport<IssueAuthorProportion>
    | DetectionReport<CommitTicketReference>
  > {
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
      case 'issue-spike-proportion':
        return this.detectorService.detectSpikeProportion(filters);
      case 'issue-bug-ratio':
        return this.detectorService.detectBugRatio(filters);
      case 'issue-scope-updates':
        return this.detectorService.detectScopeUpdates(filters);
      case 'issue-commit-ticket-linkage':
        return this.commitTicketLinkageService.detectCommitTicketLinkage();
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
