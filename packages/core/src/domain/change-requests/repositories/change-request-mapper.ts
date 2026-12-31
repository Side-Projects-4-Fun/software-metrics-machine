import type { TimeZoneProvider } from '../../../infrastructure/timezone-provider';
import { shouldIncludeTimestampForWeekendsMode } from '../../metric-samples';
import type { ChangeRequestDetails, ChangeRequestFilters } from '../change-request-types';
import type {
  PullRequestCommentJsonResponse,
  PullRequestJsonResponse,
  PullRequestLabelJsonResponse,
} from '../../../providers/github/github-response-types';

const EMPTY_COMMENT_REACTIONS: PullRequestCommentJsonResponse['reactions'] = {
  url: '',
  total_count: 0,
  '+1': 0,
  '-1': 0,
  laugh: 0,
  hooray: 0,
  confused: 0,
  heart: 0,
  rocket: 0,
  eyes: 0,
};

function mapCommentReactions(
  reactions: PullRequestCommentJsonResponse['reactions'] | undefined
): ChangeRequestDetails['comments'][number]['reactions'] {
  const value = reactions || EMPTY_COMMENT_REACTIONS;
  return {
    url: value.url || '',
    total_count: value.total_count || 0,
    '+1': value['+1'] || 0,
    '-1': value['-1'] || 0,
    laugh: value.laugh || 0,
    hooray: value.hooray || 0,
    confused: value.confused || 0,
    heart: value.heart || 0,
    rocket: value.rocket || 0,
    eyes: value.eyes || 0,
  };
}

function mapCommentToDetails(
  comment: PullRequestCommentJsonResponse
): ChangeRequestDetails['comments'][number] {
  return {
    url: comment.url,
    body: comment.body,
    ...(comment.path ? { path: comment.path } : {}),
    change_request_review_id: comment.pull_request_review_id || 0,
    id: comment.id,
    createdAt: comment.created_at,
    author: {
      login: comment.user?.login || 'unknown',
      id: comment.user?.id || 0,
    },
    reactions: mapCommentReactions(comment.reactions),
  };
}

export function mapChangeRequestToDetails(
  pr: PullRequestJsonResponse,
  commentsForChangeRequest: PullRequestCommentJsonResponse[]
): ChangeRequestDetails {
  return {
    id: Number(pr.id),
    number: Number(pr.number),
    title: pr.title,
    description: pr.body || '',
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    mergedAt: pr.merged_at || undefined,
    closedAt: pr.closed_at || undefined,
    author: {
      login: pr.user?.login || 'unknown',
      id: pr.user?.id || 0,
    },
    labels: (pr.labels || []).map((label: PullRequestLabelJsonResponse) => ({ ...label })),
    state: pr.state as ChangeRequestDetails['state'],
    url: pr.html_url || '',
    totalComments: commentsForChangeRequest.length,
    comments: commentsForChangeRequest.map(mapCommentToDetails),
  };
}

export function normalizeChangeRequestFilterList(value?: string | string[]): string[] {
  if (!value) {
    return [];
  }

  const values = Array.isArray(value) ? value : [value];
  return values
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function applyPayloadChangeRequestFilters(
  changeRequests: PullRequestJsonResponse[],
  filters: ChangeRequestFilters | undefined,
  timeZoneProvider: TimeZoneProvider
): PullRequestJsonResponse[] {
  if (!filters) {
    return changeRequests;
  }

  const labels = normalizeChangeRequestFilterList(filters.labels);
  const labelSet = labels.length ? new Set(labels.map((label) => label.toLowerCase())) : null;

  return changeRequests.filter((changeRequest) => {
    if (
      !shouldIncludeTimestampForWeekendsMode(
        getChangeRequestMetricDate(changeRequest),
        filters.cleaning?.weekends,
        (dateString) => isChangeRequestWeekday(dateString, timeZoneProvider)
      )
    ) {
      return false;
    }

    if (
      labelSet &&
      !(changeRequest.labels || []).some((label) => labelSet.has(label.name.toLowerCase()))
    ) {
      return false;
    }

    if (
      filters.state === 'draft' &&
      !(changeRequest as PullRequestJsonResponse & { draft?: boolean }).draft
    ) {
      return false;
    }

    return true;
  });
}

export function getChangeRequestMetricDate(changeRequest: PullRequestJsonResponse): string {
  return changeRequest.merged_at || changeRequest.closed_at || changeRequest.created_at;
}

function isChangeRequestWeekday(
  dateString: string | undefined,
  timeZoneProvider: TimeZoneProvider
): boolean {
  if (!dateString) {
    return true;
  }

  const dateKey = timeZoneProvider.getDateKey(dateString);
  const [year, month, day] = dateKey.split('-').map(Number);
  const timezoneDay = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
  return timezoneDay >= 1 && timezoneDay <= 5;
}
