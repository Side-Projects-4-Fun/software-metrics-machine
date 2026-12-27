import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi, type MockInstance } from 'vitest';
import {
  buildDetectionReport,
  ChangeRequestsDetectorService,
  type ReadChangeRequestsRepository,
  type TestFileReviewComment,
} from '@smmachine/core';
import { ChangeRequestsDetectorController } from '../src/controllers/change-requests-detectors.controller';

const report = buildDetectionReport<TestFileReviewComment>({
  detectorId: 'cr-test-file-review-comments',
  namespace: 'cr',
  total: 2,
  matched: [
    {
      item: {
        changeRequestId: 101,
        changeRequestNumber: 7,
        changeRequestTitle: 'Add checkout flow',
        changeRequestUrl: 'https://github.com/acme/widgets/pull/7',
        commentId: 1,
        reviewId: 10,
        path: 'src/cart.test.ts',
        isTestFile: true,
        body: 'Add a case for the empty cart.',
        author: 'reviewer',
        createdAt: '2026-01-05T13:00:00Z',
      },
      evidence: {
        description: 'Review comment on test file src/cart.test.ts in change request #7',
      },
    },
  ],
  unmatched: [
    {
      changeRequestId: 101,
      changeRequestNumber: 7,
      changeRequestTitle: 'Add checkout flow',
      changeRequestUrl: 'https://github.com/acme/widgets/pull/7',
      commentId: 2,
      reviewId: 10,
      path: 'src/cart.ts',
      isTestFile: false,
      body: 'Please add a checkout regression test.',
      author: 'reviewer',
      createdAt: '2026-01-05T13:05:00Z',
    },
  ],
  summary: { testFilePercent: 50, testFiles: ['src/cart.test.ts'] },
});

function createController(): {
  controller: ChangeRequestsDetectorController;
  detectTestFileReviewComments: MockInstance<
    ChangeRequestsDetectorService['detectTestFileReviewComments']
  >;
} {
  const repository: ReadChangeRequestsRepository = {
    loadChangeRequestsWithFilters: vi
      .fn<ReadChangeRequestsRepository['loadChangeRequestsWithFilters']>()
      .mockResolvedValue([]),
  };
  const service = new ChangeRequestsDetectorService(repository);
  const detectTestFileReviewComments = vi
    .spyOn(service, 'detectTestFileReviewComments')
    .mockResolvedValue(report);

  return {
    controller: new ChangeRequestsDetectorController(service),
    detectTestFileReviewComments,
  };
}

describe('ChangeRequestsDetectorController', () => {
  it('runs the test-file-review-comments detector by default', async () => {
    const { controller, detectTestFileReviewComments } = createController();

    const result = await controller.detect();

    expect(detectTestFileReviewComments).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      authors: undefined,
      excludeAuthors: undefined,
      excludeCommenters: undefined,
      labels: undefined,
      state: undefined,
      rawFilters: undefined,
      cleaning: { weekends: 'include', outlierMode: 'include' },
    });
    expect(result.detectorId).toBe('cr-test-file-review-comments');
  });

  it('accepts the alias and canonical catalog id', async () => {
    const { controller, detectTestFileReviewComments } = createController();

    await controller.detect('test-file-review-comments');
    await controller.detect('cr-test-file-review-comments');

    expect(detectTestFileReviewComments).toHaveBeenCalledTimes(2);
  });

  it('forwards query filters', async () => {
    const { controller, detectTestFileReviewComments } = createController();

    await controller.detect(
      'test-file-review-comments',
      '2026-01-01',
      '2026-01-31',
      'alice,bob',
      'bot',
      'ci',
      'feature',
      'merged',
      'state=merged',
      'exclude',
      'flag'
    );

    expect(detectTestFileReviewComments).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      authors: 'alice,bob',
      excludeAuthors: 'bot',
      excludeCommenters: 'ci',
      labels: 'feature',
      state: 'merged',
      rawFilters: 'state=merged',
      cleaning: { weekends: 'exclude', outlierMode: 'flag' },
    });
  });

  it('rejects a raw_filters query parameter that is not a single string', async () => {
    const { controller, detectTestFileReviewComments } = createController();

    await expect(
      controller.detect(
        'test-file-review-comments',
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        ['state=merged']
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(detectTestFileReviewComments).not.toHaveBeenCalled();
  });

  it('rejects an unknown detector', async () => {
    const { controller } = createController();

    await expect(controller.detect('unknown')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a detector from another namespace', async () => {
    const { controller } = createController();

    await expect(controller.detect('flaky-tests')).rejects.toBeInstanceOf(BadRequestException);
  });
});
