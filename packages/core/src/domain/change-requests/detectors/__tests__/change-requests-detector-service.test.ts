import { describe, expect, it, vi } from 'vitest';
import { ChangeRequestBuilder } from '../../../../test/domain/domain-builders';
import type { ReadChangeRequestsRepository } from '../../repositories/change-requests-repository';
import { ChangeRequestsDetectorService } from '../change-requests-detector-service';

describe('ChangeRequestsDetectorService', () => {
  it('loads change requests with filters and runs the detector', async () => {
    const changeRequest = new ChangeRequestBuilder()
      .withId(1)
      .withNumber(7)
      .withCommentDetails([
        { id: 1, path: 'src/cart.test.ts' },
        { id: 2, path: 'src/cart.ts' },
      ])
      .build();
    const loadChangeRequestsWithFilters = vi.fn().mockResolvedValue([changeRequest]);
    const repository: ReadChangeRequestsRepository = { loadChangeRequestsWithFilters };
    const service = new ChangeRequestsDetectorService(repository);
    const filters = { startDate: '2026-01-01', endDate: '2026-01-31', labels: ['feature'] };

    const report = await service.detectTestFileReviewComments(filters);

    expect(loadChangeRequestsWithFilters).toHaveBeenCalledWith(filters);
    expect(report.detectorId).toBe('cr-test-file-review-comments');
    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
  });

  it('defaults to empty filters', async () => {
    const loadChangeRequestsWithFilters = vi.fn().mockResolvedValue([]);
    const service = new ChangeRequestsDetectorService({ loadChangeRequestsWithFilters });

    const report = await service.detectTestFileReviewComments();

    expect(loadChangeRequestsWithFilters).toHaveBeenCalledWith({});
    expect(report.total).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
  });
});
