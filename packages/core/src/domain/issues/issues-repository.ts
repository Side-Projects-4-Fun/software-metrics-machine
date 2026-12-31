import type { Logger } from '@smmachine/utils';
import type { Repository, TimeZoneProvider } from '../../infrastructure';
import { RepositoryFactory, EnvironmentConfiguration } from '../../infrastructure';
import type { Issue, IssueComment, IssueProvider } from '../../domain-types';

export interface IssueFilters {
  startDate?: string;
  endDate?: string;
  status?: string;
  labels?: string[];
}

export interface FetchIssuesOptions extends IssueFilters {
  forceRefresh?: boolean;
  incrementalUpdate?: boolean;
}

export interface IssueCommentFilters {
  issueKey?: string;
  startDate?: string;
  endDate?: string;
}

export interface FetchIssueCommentsOptions extends IssueCommentFilters {
  forceRefresh?: boolean;
  incrementalUpdate?: boolean;
}

export interface IssuesRepository {
  readonly provider: IssueProvider;
  getIssues(filters?: IssueFilters): Promise<Issue[]>;
  getComments(filters?: IssueCommentFilters): Promise<IssueComment[]>;
}

export class CachedIssuesRepository implements IssuesRepository {
  readonly provider: IssueProvider;
  private issuesRepository: Repository<Issue>;
  private commentsRepository: Repository<IssueComment>;
  private timeZoneProvider: TimeZoneProvider;

  constructor(
    provider: IssueProvider,
    cacheDir: string,
    logger: Logger,
    timeZoneProvider: TimeZoneProvider,
    private config: EnvironmentConfiguration = new EnvironmentConfiguration()
  ) {
    this.provider = provider;
    this.timeZoneProvider = timeZoneProvider;
    this.issuesRepository = RepositoryFactory.create<Issue>(
      `${cacheDir}/issues.json`,
      logger,
      this.config
    );
    this.commentsRepository = RepositoryFactory.create<IssueComment>(
      `${cacheDir}/comments.json`,
      logger,
      this.config
    );
  }

  async getIssues(filters?: IssueFilters): Promise<Issue[]> {
    const fromCache = await this.issuesRepository.loadAll();
    return this.applyFilters(fromCache, filters);
  }

  async getComments(filters?: IssueCommentFilters): Promise<IssueComment[]> {
    const fromCache = await this.commentsRepository.loadAll();
    return this.applyCommentFilters(fromCache, filters);
  }

  private toStartBoundary(value?: string): string | undefined {
    return value ? this.timeZoneProvider.getStartOfDayBoundary(value).toISOString() : undefined;
  }

  private toEndBoundary(value?: string): string | undefined {
    return value ? this.timeZoneProvider.getEndOfDayBoundary(value).toISOString() : undefined;
  }

  private applyFilters(issues: Issue[], filters?: IssueFilters): Issue[] {
    if (!filters) {
      return issues;
    }

    const start = this.toStartBoundary(filters.startDate);
    const end = this.toEndBoundary(filters.endDate);
    const status = filters.status?.toLowerCase();
    const labels = filters.labels?.map((label) => label.toLowerCase());

    return issues.filter((issue) => {
      if (start || end) {
        const createdAt = new Date(issue.createdAt);
        if (Number.isNaN(createdAt.getTime())) {
          return false;
        }
        if (start && createdAt < new Date(start)) return false;
        if (end && createdAt > new Date(end)) return false;
      }

      if (status && issue.status.toLowerCase() !== status) {
        return false;
      }

      if (labels && labels.length > 0) {
        const issueLabels = (issue.labels ?? []).map((label) => label.toLowerCase());
        if (!labels.some((label) => issueLabels.includes(label))) {
          return false;
        }
      }

      return true;
    });
  }

  private applyCommentFilters(
    comments: IssueComment[],
    filters?: IssueCommentFilters
  ): IssueComment[] {
    if (!filters) {
      return comments;
    }

    const start = this.toStartBoundary(filters.startDate);
    const end = this.toEndBoundary(filters.endDate);

    return comments.filter((comment) => {
      if (filters.issueKey && comment.issueKey !== filters.issueKey) {
        return false;
      }

      if (start || end) {
        const createdAt = new Date(comment.createdAt);
        if (Number.isNaN(createdAt.getTime())) {
          return false;
        }
        if (start && createdAt < new Date(start)) return false;
        if (end && createdAt > new Date(end)) return false;
      }

      return true;
    });
  }
}
