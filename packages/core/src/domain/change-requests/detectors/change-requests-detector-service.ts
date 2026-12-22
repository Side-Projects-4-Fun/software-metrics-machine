import type { DetectionReport } from '../../../detectors';
import type { ChangeRequestFilters } from '../change-request-types';
import type { ReadChangeRequestsRepository } from '../repositories/change-requests-repository';
import {
  TestFileReviewCommentsDetector,
  type TestFileReviewComment,
} from './test-file-review-comments-detector';

export class ChangeRequestsDetectorService {
  private readonly testFileReviewCommentsDetector = new TestFileReviewCommentsDetector();

  constructor(private readonly changeRequestRepository: ReadChangeRequestsRepository) {}

  async detectTestFileReviewComments(
    filters: ChangeRequestFilters = {}
  ): Promise<DetectionReport<TestFileReviewComment>> {
    const changeRequests =
      await this.changeRequestRepository.loadChangeRequestsWithFilters(filters);
    return this.testFileReviewCommentsDetector.detect(changeRequests);
  }
}
