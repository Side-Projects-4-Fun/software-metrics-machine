import type { Issue } from '../../../domain-types';
import {
  buildDetectionReport,
  type DetectionEvidence,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
} from '../../../detectors';

function toTimestamp(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

export class IssueScopeUpdatesDetector implements Detector<Issue> {
  readonly id = 'issue-scope-updates';
  readonly namespace = 'issue' as const;
  readonly description =
    'Tickets whose updatedAt timestamp is later than their createdAt timestamp.';

  detect(issues: Issue[]): DetectionReport<Issue> {
    const matched: Array<DetectionMatch<Issue>> = [];
    const unmatched: Issue[] = [];
    let ticketsNotUpdatedAfterCreation = 0;
    let unknownUpdateStatusTickets = 0;

    for (const issue of issues) {
      const createdAt = toTimestamp(issue.createdAt);
      const updatedAt = toTimestamp(issue.updatedAt);

      if (createdAt === undefined || updatedAt === undefined) {
        unknownUpdateStatusTickets += 1;
        unmatched.push(issue);
        continue;
      }

      if (updatedAt > createdAt) {
        matched.push({
          item: issue,
          evidence: this.buildEvidence(issue, updatedAt - createdAt),
        });
        continue;
      }

      ticketsNotUpdatedAfterCreation += 1;
      unmatched.push(issue);
    }

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: issues.length,
      matched,
      unmatched,
      summary: {
        totalTickets: issues.length,
        ticketsUpdatedAfterCreation: matched.length,
        ticketsNotUpdatedAfterCreation,
        unknownUpdateStatusTickets,
      },
    });
  }

  private buildEvidence(issue: Issue, elapsedMilliseconds: number): DetectionEvidence {
    const daysAfterCreation = Math.round((elapsedMilliseconds / 86_400_000) * 100) / 100;

    return {
      description: `Issue ${issue.key ?? issue.id} was updated after creation.`,
      details: {
        key: issue.key ?? issue.id,
        title: issue.title,
        url: issue.url,
        createdAt: issue.createdAt,
        updatedAt: issue.updatedAt,
        daysAfterCreation,
      },
    };
  }
}
