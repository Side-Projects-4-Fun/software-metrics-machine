import { ApiParams, fetchAPI } from './client';

type MetricOutlier = {
  value: number;
  timestamp: string;
  lowerBound: number;
  upperBound: number;
  item: Record<string, unknown>;
};

type DescriptionQualityGrade = 'excellent' | 'good' | 'fair' | 'poor' | 'missing';

type DescriptionSignalId =
  | 'description'
  | 'length'
  | 'sections'
  | 'lists'
  | 'testing'
  | 'issue_reference'
  | 'links'
  | 'code_or_screenshots';

interface DescriptionSignal {
  id: DescriptionSignalId;
  label: string;
  weight: number;
  present: boolean;
  score: number;
}

interface ChangeRequestDescriptionAssessment {
  id: number;
  number: number;
  title: string;
  author: string;
  url: string;
  score: number;
  grade: DescriptionQualityGrade;
  wordCount: number;
  characterCount: number;
  signals: DescriptionSignal[];
  missingSignals: DescriptionSignalId[];
}

interface ChangeRequestDescriptionQuality {
  totalChangeRequests: number;
  withDescription: number;
  missingDescription: number;
  averageScore: number;
  medianScore: number;
  averageScoreWithDescription: number;
  gradeDistribution: Record<DescriptionQualityGrade, number>;
  signalCoverage: Array<{
    id: DescriptionSignalId;
    label: string;
    weight: number;
    withSignal: number;
    withoutSignal: number;
    coverage: number;
  }>;
  byAuthor: Array<{
    author: string;
    changeRequests: number;
    averageScore: number;
    missingDescriptions: number;
    lowQuality: number;
  }>;
  lowestScoring: ChangeRequestDescriptionAssessment[];
  highestScoring: ChangeRequestDescriptionAssessment[];
}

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

export interface TestFileReviewCommentsDetectionReport {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{
    item: TestFileReviewComment;
    evidence: { description: string; details?: Record<string, unknown> };
  }>;
  unmatched: TestFileReviewComment[];
  summary?: {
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
  };
}

export const changeRequestAPI = {
  summary: (params?: ApiParams) =>
    fetchAPI<{
      total: number;
      merged: number;
      closed: number;
      open: number;
      first_change_request:
        { created?: string; createdAt?: string; created_at?: string } | string | null;
      last_change_request:
        { created?: string; createdAt?: string; created_at?: string } | string | null;
      top_themes: Array<{ text: string; value: number }>;
      labels: Array<{ label: string; change_requests: number }>;
    }>('/change-requests/summary', params),

  byAuthor: (params?: ApiParams) =>
    fetchAPI<Array<{ author: string; count: number }>>('/change-requests/by-author', params),

  reviewTime: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        author: string;
        value?: number;
        value_formatted?: string;
        method?: string;
        outliers?: MetricOutlier[];
      }>
    >('/change-requests/review-time', params),

  openThroughTime: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        date: string;
        kind?: 'Opened' | 'Closed';
        count?: number;
        open_change_requests?: number;
      }>
    >('/change-requests/through-time', params),

  openTime: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        period: string;
        value: number;
        value_formatted: string;
        method: string;
        outliers?: MetricOutlier[];
      }>
    >('/change-requests/open-time', params),

  comments: (params?: ApiParams) =>
    fetchAPI<{ comments_count: number; outliers?: MetricOutlier[] }>(
      '/change-requests/comments',
      params
    ),

  commentsByAuthor: (params?: ApiParams) =>
    fetchAPI<Array<{ author: string; count: number }>>(
      '/change-requests/comments-by-author',
      params
    ),

  firstCommentTime: (params?: ApiParams) =>
    fetchAPI<
      Array<{
        author: string;
        value: number;
        value_formatted: string;
        method: string;
        change_requests_with_comments: number;
        outliers?: MetricOutlier[];
      }>
    >('/change-requests/first-comment-time', params),

  getFilterOptions: () =>
    fetchAPI<{
      authors: string[];
      commenters: string[];
      labels: string[];
    }>('/change-requests/filter-options'),

  descriptionQuality: (params?: ApiParams) =>
    fetchAPI<ChangeRequestDescriptionQuality>('/change-requests/description-quality', params),

  evaluate: (params?: ApiParams) =>
    fetchAPI<{
      generatedAt: string;
      signals: Array<{
        id: string;
        title: string;
        description: string;
        severity: 'critical' | 'warning' | 'good';
        category: string;
        metrics: Array<{ label: string; value: string }>;
      }>;
      summary: {
        totalChangeRequests: number;
        mergedChangeRequests: number;
        openChangeRequests: number;
        commentsPerChangeRequest: number;
        reviewHours: number;
        reviewHours_formatted: string;
        openDays: number;
        openDays_formatted: string;
        method: string;
        uniqueAuthors: number;
        topReviewer?: string;
        bottleneckAuthor?: string;
        descriptionQualityScore?: number;
        descriptionMissingPercentage?: number;
      };
    }>('/change-requests/evaluate', params),

  detectTestFileReviewComments: (params?: ApiParams) =>
    fetchAPI<TestFileReviewCommentsDetectionReport>('/change-requests/detect', {
      ...params,
      detector: 'test-file-review-comments',
    }),
};
