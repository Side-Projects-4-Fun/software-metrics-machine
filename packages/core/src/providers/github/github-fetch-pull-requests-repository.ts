import { findLatestDate, type Logger } from '@smmachine/utils';
import type { Repository } from '../../infrastructure';
import { RepositoryFactory } from '../../infrastructure';
import { type GithubPrsClient } from '.';
import type {
  PullRequestCommentJsonResponse,
  PullRequestJsonResponse,
} from './github-response-types';
import type { EnvironmentConfiguration } from '../../';
import { ChangeRequestFiltersRepository } from '../../domain/change-requests/repositories/change-request-filters-repository';

type FetchPullRequestsOptions = {
  startDate?: string;
  endDate?: string;
  forceRefresh?: boolean;
  incrementalUpdate?: boolean;
  rawFilters?: string;
};

export interface PullRequestsRepository {
  fetchPRs(options?: {
    startDate?: string;
    endDate?: string;
    forceRefresh?: boolean;
    incrementalUpdate?: boolean;
    rawFilters?: string;
  }): Promise<PullRequestJsonResponse[]>;

  fetchPRComments(
    prNumber: number,
    options?: { forceRefresh?: boolean; incrementalUpdate?: boolean }
  ): Promise<PullRequestCommentJsonResponse[]>;
}

export class GitHubPullRequestsFetchRepository implements PullRequestsRepository {
  private pullRequestsRepository: Repository<PullRequestJsonResponse>;
  private pullRequestCommentsRepository: Repository<PullRequestCommentJsonResponse>;
  private pullRequestFiltersRepository: ChangeRequestFiltersRepository;

  constructor(
    private githubPrsClient: GithubPrsClient,
    config: EnvironmentConfiguration,
    private logger: Logger
  ) {
    const providerDir = config.getPathFromGitProvider();
    this.pullRequestsRepository = RepositoryFactory.create<PullRequestJsonResponse>(
      `${providerDir}/prs.json`,
      logger,
      config
    );
    this.pullRequestCommentsRepository = RepositoryFactory.create<PullRequestCommentJsonResponse>(
      `${providerDir}/pr-comments.json`,
      logger,
      config
    );
    this.pullRequestFiltersRepository = new ChangeRequestFiltersRepository(config, logger);
  }

  async fetchPRs(options?: FetchPullRequestsOptions): Promise<PullRequestJsonResponse[]> {
    const fromCache = await this.pullRequestsRepository.loadAll();

    if (options?.incrementalUpdate && fromCache.length > 0) {
      return this.refreshIncrementalPRs(fromCache, options);
    }

    if (
      (options?.startDate || options?.endDate) &&
      !options?.forceRefresh &&
      fromCache.length > 0
    ) {
      return this.mergePRRangeWithCache(fromCache, options);
    }

    if (!options?.forceRefresh && fromCache.length > 0) {
      this.logger.debug(`Using cached PRs: ${fromCache.length} records`);
      return fromCache;
    }

    return this.fetchAndStorePRs(options);
  }

  private async refreshIncrementalPRs(
    fromCache: PullRequestJsonResponse[],
    options: FetchPullRequestsOptions
  ): Promise<PullRequestJsonResponse[]> {
    const latestDate = findLatestDate(fromCache.map((pr) => pr.updated_at));
    this.logger.info(`Incremental update: fetching PRs updated after ${latestDate}...`);
    const freshPRs = await this.fetchPRsFromClient({
      startDate: latestDate,
      endDate: options.endDate,
      rawFilters: options.rawFilters,
    });
    const merged = this.mergePRs(fromCache, freshPRs);
    await this.persistPRs(merged);
    return merged;
  }

  private async mergePRRangeWithCache(
    fromCache: PullRequestJsonResponse[],
    options: FetchPullRequestsOptions
  ): Promise<PullRequestJsonResponse[]> {
    this.logger.info(
      `Fetching PRs for range [${options.startDate || 'any'}..${options.endDate || 'any'}] and merging with cache...`
    );
    const freshPRs = await this.fetchPRsFromClient({
      startDate: options.startDate,
      endDate: options.endDate,
      rawFilters: options.rawFilters,
    });
    const merged = this.mergePRs(fromCache, freshPRs);
    await this.persistPRs(merged);
    return merged;
  }

  private async fetchAndStorePRs(
    options?: FetchPullRequestsOptions
  ): Promise<PullRequestJsonResponse[]> {
    this.logger.info('Fetching PRs from GitHub...');
    const freshPRs = await this.fetchPRsFromClient({
      startDate: options?.startDate,
      endDate: options?.endDate,
      rawFilters: options?.rawFilters,
    });
    await this.persistPRs(freshPRs);
    return freshPRs;
  }

  private async fetchPRsFromClient(options: {
    startDate?: string;
    endDate?: string;
    rawFilters?: string;
  }): Promise<PullRequestJsonResponse[]> {
    return this.githubPrsClient.fetchPRs({
      startDate: options.startDate,
      endDate: options.endDate,
      rawFilters: options.rawFilters,
    });
  }

  private async persistPRs(prs: PullRequestJsonResponse[]): Promise<void> {
    await this.pullRequestsRepository.saveAll(prs);
    await this.refreshFilterOptions();
  }

  private async refreshFilterOptions(): Promise<void> {
    await this.pullRequestFiltersRepository.refreshOptions();
  }

  private mergePRs(
    existing: PullRequestJsonResponse[],
    incoming: PullRequestJsonResponse[]
  ): PullRequestJsonResponse[] {
    const map = new Map<string, PullRequestJsonResponse>();
    for (const pr of existing) map.set(pr.id, pr);
    for (const pr of incoming) map.set(pr.id, pr);
    return Array.from(map.values());
  }

  async fetchPRComments(
    prNumber: number,
    options?: { forceRefresh?: boolean; incrementalUpdate?: boolean }
  ): Promise<PullRequestCommentJsonResponse[]> {
    const fromCache = await this.pullRequestCommentsRepository.loadAll();
    const cachedCommentsForPR = fromCache.filter((comment) =>
      comment.pull_request_url.includes(`/pulls/${prNumber}`)
    );

    if (options?.incrementalUpdate && cachedCommentsForPR.length > 0) {
      const latestDate = this.findLatestCommentDate(cachedCommentsForPR);
      this.logger.info(
        `Incremental update for PR #${prNumber}: fetching comments updated after ${latestDate}...`
      );
      const freshComments = await this.githubPrsClient.fetchPRComments(prNumber);
      const filtered = freshComments.filter(
        (c) => !c.updated_at || new Date(c.updated_at) >= new Date(latestDate)
      );
      const merged = this.mergeCommentsByIdForPR(cachedCommentsForPR, filtered);
      const otherComments = fromCache.filter(
        (comment) => !comment.pull_request_url.includes(`/pulls/${prNumber}`)
      );
      const updatedComments = otherComments.concat(merged);
      await this.pullRequestCommentsRepository.saveAll(updatedComments);
      return merged;
    }

    if (!options?.forceRefresh && cachedCommentsForPR.length > 0) {
      this.logger.debug(
        `Using cached comments for PR #${prNumber}: ${cachedCommentsForPR.length} records`
      );
      return cachedCommentsForPR;
    }

    this.logger.info(`Fetching comments for PR #${prNumber} from GitHub...`);
    const freshComments = await this.githubPrsClient.fetchPRComments(prNumber);

    const updatedComments = fromCache
      .filter((comment) => !comment.pull_request_url.includes(`/pulls/${prNumber}`))
      .concat(freshComments);

    await this.pullRequestCommentsRepository.saveAll(updatedComments);

    return freshComments;
  }

  private findLatestCommentDate(comments: PullRequestCommentJsonResponse[]): string {
    return findLatestDate(comments.map((c) => c.updated_at));
  }

  private mergeCommentsByIdForPR(
    existing: PullRequestCommentJsonResponse[],
    incoming: PullRequestCommentJsonResponse[]
  ): PullRequestCommentJsonResponse[] {
    const map = new Map<string, PullRequestCommentJsonResponse>();
    for (const comment of existing) map.set(String(comment.id), comment);
    for (const comment of incoming) map.set(String(comment.id), comment);
    return Array.from(map.values());
  }
}
