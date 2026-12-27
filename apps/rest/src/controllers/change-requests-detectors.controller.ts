import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  ChangeRequestsDetectorService,
  parseMetricCleaningOptions,
  resolveDetectorId,
  type ChangeRequestFilters,
  type DetectionReport,
  type TestFileReviewComment,
} from '@smmachine/core';
import { requireSingleStringQueryParam } from '../utils/query-param';

const SUPPORTED_DETECTORS = 'test-file-review-comments';

@ApiTags('Change Request Detectors')
@Controller()
export class ChangeRequestsDetectorController {
  constructor(private readonly detectorService: ChangeRequestsDetectorService) {}

  @Get('/change-requests/detect')
  async detect(
    @Query('detector') detector?: string,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
    @Query('authors') authors?: string,
    @Query('exclude_authors') excludeAuthors?: string,
    @Query('exclude_commenters') excludeCommenters?: string,
    @Query('labels') labels?: string,
    @Query('status') status?: string,
    @Query('raw_filters') rawFilters?: unknown,
    @Query('weekends') weekends?: string,
    @Query('outlier_mode') outlierMode?: string
  ): Promise<DetectionReport<TestFileReviewComment>> {
    const requestedDetector = detector ?? 'test-file-review-comments';
    const detectorId = resolveDetectorId(requestedDetector);
    const normalizedRawFilters = requireSingleStringQueryParam(rawFilters, 'raw_filters');

    if (!detectorId) {
      throw new BadRequestException(
        `Unknown detector "${requestedDetector}". Supported: ${SUPPORTED_DETECTORS}.`
      );
    }

    const filters: ChangeRequestFilters = {
      startDate,
      endDate,
      authors,
      excludeAuthors,
      excludeCommenters,
      labels,
      state: status as ChangeRequestFilters['state'],
      rawFilters: normalizedRawFilters,
      cleaning: parseMetricCleaningOptions({ weekends, outlierMode }),
    };

    switch (detectorId) {
      case 'cr-test-file-review-comments':
        return this.detectorService.detectTestFileReviewComments(filters);
      default:
        throw new BadRequestException(
          `Detector "${requestedDetector}" is not a change request detector. Supported: ${SUPPORTED_DETECTORS}.`
        );
    }
  }
}
