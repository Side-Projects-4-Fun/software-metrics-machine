import { ApiParams, fetchAPI } from './client';

export type IssueProvider = 'jira' | 'github' | 'jira-csv';

export interface Issue {
  id: string;
  key?: string;
  title: string;
  description?: string;
  status: string;
  assignee?: string;
  author?: string;
  createdAt: string;
  labels?: string[];
  storyPoints?: number | string;
  provider?: IssueProvider;
  url?: string;
  updatedAt?: string;
  closedAt?: string;
}

export interface IssueMetricsResponse {
  provider: IssueProvider;
  totalIssues: number;
  issues: Issue[];
}

export interface IssueAuthorProportion {
  author: string;
  tickets: number;
  proportion: number;
  proportionPercent: number;
}

export interface CommitTicketReference {
  hash: string;
  subject: string;
  author: string;
  timestamp?: string;
  ticketKeys: string[];
}

export interface DetectionEvidence {
  description: string;
  patternId?: string;
  captures?: Record<string, string>;
  details?: Record<string, unknown>;
}

export interface IssueDetectionReport<Item> {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{ item: Item; evidence: DetectionEvidence }>;
  unmatched: Item[];
  summary?: Record<string, unknown>;
}

export type IssueDetectorName =
  | 'bdd-style'
  | 'author-proportion'
  | 'spike-proportion'
  | 'bug-ratio'
  | 'scope-updates'
  | 'commit-ticket-linkage';

function detect<Item>(
  detector: IssueDetectorName,
  params?: ApiParams
): Promise<IssueDetectionReport<Item>> {
  return fetchAPI<IssueDetectionReport<Item>>('/issues/detect', { ...params, detector });
}

export const issueAPI = {
  metrics: (params?: ApiParams) =>
    fetchAPI<IssueMetricsResponse>('/api/metrics/issues', params),

  detectBddStyle: (params?: ApiParams) => detect<Issue>('bdd-style', params),

  detectAuthorProportion: (params?: ApiParams) =>
    detect<IssueAuthorProportion>('author-proportion', params),

  detectSpikeProportion: (params?: ApiParams) => detect<Issue>('spike-proportion', params),

  detectBugRatio: (params?: ApiParams) => detect<Issue>('bug-ratio', params),

  detectScopeUpdates: (params?: ApiParams) => detect<Issue>('scope-updates', params),

  detectCommitTicketLinkage: () => detect<CommitTicketReference>('commit-ticket-linkage'),
};
