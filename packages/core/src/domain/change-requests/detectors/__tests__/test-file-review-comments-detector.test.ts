import { describe, expect, it } from 'vitest';
import { ChangeRequestBuilder } from '../../../../test/domain/domain-builders';
import { TestFileReviewCommentsDetector } from '../test-file-review-comments-detector';

describe('TestFileReviewCommentsDetector', () => {
  const detector = new TestFileReviewCommentsDetector();

  it('splits review comments by whether they target a test file', () => {
    const changeRequest = new ChangeRequestBuilder()
      .withId(101)
      .withNumber(7)
      .withTitle('Add checkout flow')
      .withUrl('https://github.com/acme/widgets/pull/7')
      .withCommentDetails([
        {
          id: 1,
          path: 'src/cart.ts',
          body: 'Please add a checkout regression test.',
          author: { login: 'reviewer', id: 601 },
          createdAt: '2026-01-05T13:00:00Z',
        },
        {
          id: 2,
          path: 'src/cart.test.ts',
          body: 'Add a case for the empty cart.',
          author: { login: 'reviewer', id: 601 },
          createdAt: '2026-01-05T13:05:00Z',
        },
        {
          id: 3,
          path: 'src/cart.test.ts',
          body: 'Also cover invalid coupons.',
          author: { login: 'alice', id: 501 },
          createdAt: '2026-01-05T13:10:00Z',
        },
      ])
      .build();

    const report = detector.detect([changeRequest]);

    expect(report.detectorId).toBe('cr-test-file-review-comments');
    expect(report.namespace).toBe('cr');
    expect(report.total).toBe(3);
    expect(report.matchedCount).toBe(2);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(66.67);
    expect(report.matched.map((match) => match.item.path)).toEqual([
      'src/cart.test.ts',
      'src/cart.test.ts',
    ]);
    expect(report.matched[0].item).toMatchObject({
      changeRequestId: 101,
      changeRequestNumber: 7,
      changeRequestTitle: 'Add checkout flow',
      commentId: 2,
      path: 'src/cart.test.ts',
      isTestFile: true,
      body: 'Add a case for the empty cart.',
      author: 'reviewer',
    });
    expect(report.matched[0].evidence.description).toBe(
      'Review comment on test file src/cart.test.ts in change request #7'
    );
    expect(report.matched[0].evidence.details).toMatchObject({
      changeRequestNumber: 7,
      commentId: 2,
      path: 'src/cart.test.ts',
      author: 'reviewer',
    });
    expect(report.unmatched).toHaveLength(1);
    expect(report.unmatched[0].path).toBe('src/cart.ts');
    expect(report.unmatched[0].isTestFile).toBe(false);
    expect(report.summary).toEqual({
      totalChangeRequests: 1,
      changeRequestsWithTestFileComments: 1,
      changeRequestsWithoutTestFileComments: 0,
      totalComments: 3,
      testFileComments: 2,
      nonTestFileComments: 1,
      missingPathComments: 0,
      testFilePercent: 66.67,
      testFiles: ['src/cart.test.ts'],
      testFileCommentCounts: { 'src/cart.test.ts': 2 },
    });
  });

  it('counts change requests with test-file comments and sorts test files', () => {
    const first = new ChangeRequestBuilder()
      .withId(201)
      .withNumber(8)
      .withCommentDetails([
        { id: 1, path: 'tests/test_checkout.py' },
        { id: 2, path: 'src/cart.test.ts' },
      ])
      .build();
    const second = new ChangeRequestBuilder()
      .withId(202)
      .withNumber(9)
      .withCommentDetails([{ id: 3, path: 'src/checkout.ts' }])
      .build();

    const report = detector.detect([first, second]);

    expect(report.total).toBe(3);
    expect(report.matchedCount).toBe(2);
    expect(report.matchPercent).toBe(66.67);
    expect(report.summary).toMatchObject({
      totalChangeRequests: 2,
      changeRequestsWithTestFileComments: 1,
      changeRequestsWithoutTestFileComments: 1,
      testFiles: ['src/cart.test.ts', 'tests/test_checkout.py'],
      testFileCommentCounts: {
        'src/cart.test.ts': 1,
        'tests/test_checkout.py': 1,
      },
    });
  });

  it('keeps comments without a file path as unmatched and reports them', () => {
    const changeRequest = new ChangeRequestBuilder()
      .withId(301)
      .withNumber(10)
      .withCommentDetails([
        { id: 1, body: 'Looks good' },
        { id: 2, path: '   ', body: 'Blank path' },
      ])
      .build();

    const report = detector.detect([changeRequest]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(2);
    expect(report.summary).toMatchObject({
      totalComments: 2,
      testFileComments: 0,
      nonTestFileComments: 2,
      missingPathComments: 2,
      testFilePercent: 0,
      testFiles: [],
      testFileCommentCounts: {},
    });
    expect(report.unmatched[0].path).toBeUndefined();
  });

  it('returns an empty report when there are no comments', () => {
    const changeRequest = new ChangeRequestBuilder().withId(401).withNumber(11).build();

    const report = detector.detect([changeRequest]);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      totalChangeRequests: 1,
      changeRequestsWithTestFileComments: 0,
      changeRequestsWithoutTestFileComments: 1,
      totalComments: 0,
      testFileComments: 0,
      nonTestFileComments: 0,
      missingPathComments: 0,
      testFiles: [],
      testFileCommentCounts: {},
    });
  });
});
