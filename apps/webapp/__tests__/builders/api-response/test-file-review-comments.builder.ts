import type { TestFileReviewCommentsDetectionReport } from '@/server/api/changeRequest';

type TestFileReviewCommentsSummary = NonNullable<TestFileReviewCommentsDetectionReport['summary']>;

export class TestFileReviewCommentsBuilder {
  private data: TestFileReviewCommentsDetectionReport = {
    detectorId: 'cr-test-file-review-comments',
    namespace: 'cr',
    total: 2,
    matchedCount: 1,
    unmatchedCount: 1,
    matchRate: 0.5,
    matchPercent: 50,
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
    summary: {
      totalChangeRequests: 2,
      changeRequestsWithTestFileComments: 1,
      changeRequestsWithoutTestFileComments: 1,
      totalComments: 2,
      testFileComments: 1,
      nonTestFileComments: 1,
      missingPathComments: 0,
      testFilePercent: 50,
      testFiles: ['src/cart.test.ts'],
      testFileCommentCounts: { 'src/cart.test.ts': 1 },
    },
  };

  withSummary(overrides: Partial<TestFileReviewCommentsSummary>): this {
    this.data.summary = { ...this.data.summary!, ...overrides };
    return this;
  }

  withEmpty(): this {
    this.data = {
      ...this.data,
      total: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: Number.NaN,
      matchPercent: Number.NaN,
      matched: [],
      unmatched: [],
      summary: {
        totalChangeRequests: 0,
        changeRequestsWithTestFileComments: 0,
        changeRequestsWithoutTestFileComments: 0,
        totalComments: 0,
        testFileComments: 0,
        nonTestFileComments: 0,
        missingPathComments: 0,
        testFilePercent: Number.NaN,
        testFiles: [],
        testFileCommentCounts: {},
      },
    };
    return this;
  }

  build(): TestFileReviewCommentsDetectionReport {
    return {
      ...this.data,
      matched: this.data.matched.map((match) => ({
        ...match,
        item: { ...match.item },
        evidence: { ...match.evidence },
      })),
      unmatched: this.data.unmatched.map((item) => ({ ...item })),
      ...(this.data.summary
        ? {
            summary: {
              ...this.data.summary,
              testFiles: [...this.data.summary.testFiles],
              testFileCommentCounts: { ...this.data.summary.testFileCommentCounts },
            },
          }
        : {}),
    };
  }
}
