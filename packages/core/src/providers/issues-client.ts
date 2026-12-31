import type { Issue, IssueComment, IssueProvider } from '../domain-types';

export function parseStoryPointsValue(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }

    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

export interface IssueQueryOptions {
  startDate?: string;
  endDate?: string;
  status?: string;
  issueType?: string;
  labels?: string[];
  project?: string;
}

export interface IssueCommentQueryOptions {
  issueKey?: string;

  startDate?: string;
  endDate?: string;
}

export interface IssuesClient {
  readonly provider: IssueProvider;
  fetchIssues(options?: IssueQueryOptions): Promise<Issue[]>;
  fetchComments(options?: IssueCommentQueryOptions): Promise<IssueComment[]>;
}
