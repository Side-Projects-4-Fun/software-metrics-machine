import {
  buildDetectionReport,
  isTestFilePath,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
} from '../../../detectors';
import type { ChangeRequestDetails } from '../change-request-types';

export interface TestFileReviewComment {
  changeRequestId: number;
  changeRequestNumber: number;
  changeRequestTitle: string;
  changeRequestUrl: string;
  commentId: number;
  reviewId: number;
  path?: string;
  isTestFile: boolean;
  body: string;
  author: string;
  createdAt: string;
}

export interface TestFileReviewCommentsSummary {
  totalChangeRequests: number;
  changeRequestsWithTestFileComments: number;
  changeRequestsWithoutTestFileComments: number;
  totalComments: number;
  testFileComments: number;
  nonTestFileComments: number;
  missingPathComments: number;
  testFilePercent: number;
  testFiles: string[];
  testFileCommentCounts: Record<string, number>;
}

export class TestFileReviewCommentsDetector implements Detector<
  TestFileReviewComment,
  ChangeRequestDetails[]
> {
  readonly id = 'cr-test-file-review-comments';
  readonly namespace = 'cr' as const;
  readonly description = 'Review comments made on test files in change requests.';

  detect(changeRequests: ChangeRequestDetails[]): DetectionReport<TestFileReviewComment> {
    const items = changeRequests.flatMap((changeRequest) => this.toItems(changeRequest));
    const matched: Array<DetectionMatch<TestFileReviewComment>> = [];
    const unmatched: TestFileReviewComment[] = [];

    for (const item of items) {
      if (item.isTestFile) {
        matched.push({ item, evidence: this.buildEvidence(item) });
      } else {
        unmatched.push(item);
      }
    }

    const report = buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: items.length,
      matched,
      unmatched,
    });
    const commentCountsByTestFile = this.countByTestFile(matched.map((match) => match.item));
    const testFiles = Object.keys(commentCountsByTestFile);
    const changeRequestsWithTestFileComments = new Set(
      matched.map((match) => match.item.changeRequestNumber)
    ).size;

    return {
      ...report,
      summary: {
        totalChangeRequests: changeRequests.length,
        changeRequestsWithTestFileComments,
        changeRequestsWithoutTestFileComments:
          changeRequests.length - changeRequestsWithTestFileComments,
        totalComments: items.length,
        testFileComments: matched.length,
        nonTestFileComments: unmatched.length,
        missingPathComments: items.filter((item) => !item.path).length,
        testFilePercent: report.matchPercent,
        testFiles,
        testFileCommentCounts: commentCountsByTestFile,
      },
    };
  }

  private toItems(changeRequest: ChangeRequestDetails): TestFileReviewComment[] {
    return changeRequest.comments.map((comment) => {
      const path = comment.path?.trim() || undefined;

      return {
        changeRequestId: changeRequest.id,
        changeRequestNumber: changeRequest.number,
        changeRequestTitle: changeRequest.title,
        changeRequestUrl: changeRequest.url,
        commentId: comment.id,
        reviewId: comment.change_request_review_id,
        ...(path === undefined ? {} : { path }),
        isTestFile: isTestFilePath(path),
        body: comment.body,
        author: comment.author?.login || 'unknown',
        createdAt: comment.createdAt,
      };
    });
  }

  private buildEvidence(
    item: TestFileReviewComment
  ): DetectionMatch<TestFileReviewComment>['evidence'] {
    return {
      description: `Review comment on test file ${item.path} in change request #${item.changeRequestNumber}`,
      details: {
        changeRequestId: item.changeRequestId,
        changeRequestNumber: item.changeRequestNumber,
        changeRequestTitle: item.changeRequestTitle,
        commentId: item.commentId,
        reviewId: item.reviewId,
        path: item.path,
        author: item.author,
        createdAt: item.createdAt,
      },
    };
  }

  private countByTestFile(items: TestFileReviewComment[]): Record<string, number> {
    const counts = new Map<string, number>();

    for (const item of items) {
      if (!item.path) {
        continue;
      }

      counts.set(item.path, (counts.get(item.path) ?? 0) + 1);
    }

    return Object.fromEntries(
      Array.from(counts.entries()).sort(([left], [right]) => left.localeCompare(right))
    );
  }
}
