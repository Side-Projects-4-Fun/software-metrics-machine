import type { Repository } from '../../../infrastructure';
import type { TimeZoneProvider } from '../../../infrastructure/timezone-provider';
import type { ChangeRequestDetails, ChangeRequestFilters } from '../change-request-types';
import type { RawFilter } from '../../../infrastructure/parse-raw-filters-repository';
import { ParseRawFiltersRepository } from '../../../infrastructure/parse-raw-filters-repository';
import type {
  PullRequestCommentJsonResponse,
  PullRequestJsonResponse,
} from '../../../providers/github/github-response-types';
import {
  applyPayloadChangeRequestFilters,
  mapChangeRequestToDetails,
  normalizeChangeRequestFilterList,
} from './change-request-mapper';

type ChangeRequestFilterContext = {
  start: Date | null;
  end: Date | null;
  authorSet: Set<string> | null;
  excludeAuthorSet: Set<string> | null;
  state?: ChangeRequestFilters['state'];
};

export interface ReadChangeRequestsRepository {
  loadChangeRequestsWithFilters(filters?: ChangeRequestFilters): Promise<ChangeRequestDetails[]>;
}

export class ChangeRequestsRepository
  extends ParseRawFiltersRepository
  implements ReadChangeRequestsRepository
{
  constructor(
    private changeRequestsRepository: Repository<PullRequestJsonResponse>,
    private changeRequestCommentsRepository: Repository<PullRequestCommentJsonResponse>,
    private timeZoneProvider: TimeZoneProvider
  ) {
    super();
  }

  async loadChangeRequestsWithFilters(
    filters?: ChangeRequestFilters
  ): Promise<ChangeRequestDetails[]> {
    const fromCache = await this.changeRequestsRepository.loadAll();
    const allComments = await this.changeRequestCommentsRepository.loadAll();

    let rawChangeRequests = fromCache;

    if (filters) {
      const start = filters.startDate
        ? this.timeZoneProvider.getStartOfDayBoundary(filters.startDate)
        : null;
      const end = filters.endDate
        ? this.timeZoneProvider.getEndOfDayBoundary(filters.endDate)
        : null;
      const authors = normalizeChangeRequestFilterList(filters.authors);
      const excludeAuthors = normalizeChangeRequestFilterList(filters.excludeAuthors);
      const authorSet = authors.length ? new Set(authors.map((a) => a.toLowerCase())) : null;
      const excludeAuthorSet = excludeAuthors.length
        ? new Set(excludeAuthors.map((a) => a.toLowerCase()))
        : null;
      const filterContext: ChangeRequestFilterContext = {
        start,
        end,
        authorSet,
        excludeAuthorSet,
        state: filters.state,
      };

      rawChangeRequests = rawChangeRequests.filter((changeRequest) =>
        this.matchesChangeRequestFilters(changeRequest, filterContext)
      );

      rawChangeRequests = applyPayloadChangeRequestFilters(
        rawChangeRequests,
        filters,
        this.timeZoneProvider
      );
    }

    const excludeCommenters = normalizeChangeRequestFilterList(filters?.excludeCommenters);
    const excludeCommenterSet = excludeCommenters.length
      ? new Set(excludeCommenters.map((commenter) => commenter.toLowerCase()))
      : null;

    const mappedChangeRequests = rawChangeRequests.map((changeRequest: PullRequestJsonResponse) => {
      const commentsForChangeRequest = allComments
        .filter((comment) => comment.pull_request_url.includes(`/pulls/${changeRequest.number}`))
        .filter(
          (comment) =>
            !excludeCommenterSet ||
            !excludeCommenterSet.has((comment.user?.login || 'unknown').toLowerCase())
        );

      return mapChangeRequestToDetails(changeRequest, commentsForChangeRequest);
    });

    return this.applyRawFilters(mappedChangeRequests, this.parseRawFilters(filters?.rawFilters));
  }

  private matchesChangeRequestFilters(
    changeRequest: PullRequestJsonResponse,
    context: ChangeRequestFilterContext
  ): boolean {
    if (!this.matchesChangeRequestDateRange(changeRequest, context.start, context.end)) {
      return false;
    }
    if (
      !this.matchesChangeRequestAuthor(changeRequest, context.authorSet, context.excludeAuthorSet)
    ) {
      return false;
    }
    return this.matchesChangeRequestState(changeRequest, context.state);
  }

  private matchesChangeRequestDateRange(
    changeRequest: PullRequestJsonResponse,
    start: Date | null,
    end: Date | null
  ): boolean {
    if (!start && !end) {
      return true;
    }
    const created = new Date(changeRequest.created_at);
    if (start && created < start) {
      return false;
    }
    if (end && created > end) {
      return false;
    }
    return true;
  }

  private matchesChangeRequestAuthor(
    changeRequest: PullRequestJsonResponse,
    authorSet: Set<string> | null,
    excludeAuthorSet: Set<string> | null
  ): boolean {
    const login = (changeRequest.user?.login || 'unknown').toLowerCase();
    if (authorSet && !authorSet.has(login)) {
      return false;
    }
    if (excludeAuthorSet && excludeAuthorSet.has(login)) {
      return false;
    }
    return true;
  }

  private matchesChangeRequestState(
    changeRequest: PullRequestJsonResponse,
    state?: ChangeRequestFilters['state']
  ): boolean {
    if (!state) {
      return true;
    }
    if (state === 'merged') {
      return Boolean(changeRequest.merged_at);
    }
    if (state === 'closed') {
      return Boolean(changeRequest.closed_at) && !changeRequest.merged_at;
    }
    if (state === 'open') {
      return !changeRequest.closed_at && !changeRequest.merged_at;
    }
    if (state === 'draft') {
      return Boolean((changeRequest as PullRequestJsonResponse & { draft?: boolean }).draft);
    }
    return true;
  }

  private applyRawFilters(
    changeRequests: ChangeRequestDetails[],
    rawFilters: RawFilter[]
  ): ChangeRequestDetails[] {
    if (rawFilters.length === 0) {
      return changeRequests;
    }

    return changeRequests.filter((changeRequest) =>
      this.matchesRawFilters(changeRequest, rawFilters)
    );
  }
}
