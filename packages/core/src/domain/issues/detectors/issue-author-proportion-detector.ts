import type { Issue } from '../../../domain-types';
import {
  buildDetectionReport,
  type Detector,
  type DetectionMatch,
  type DetectionReport,
} from '../../../detectors';

export interface IssueAuthorProportion {
  author: string;
  tickets: number;
  proportion: number;
  proportionPercent: number;
}

const UNKNOWN_AUTHOR = 'Unknown';

export class IssueAuthorProportionDetector implements Detector<IssueAuthorProportion, Issue[]> {
  readonly id = 'issue-author-proportion';
  readonly namespace = 'issue' as const;
  readonly description = 'Proportion of tickets created by each author.';

  detect(issues: Issue[]): DetectionReport<IssueAuthorProportion> {
    const totalTickets = issues.length;
    const counts = new Map<string, number>();
    let unknownAuthorTickets = 0;

    for (const issue of issues) {
      const author = issue.author?.trim() || UNKNOWN_AUTHOR;
      counts.set(author, (counts.get(author) ?? 0) + 1);

      if (author === UNKNOWN_AUTHOR) {
        unknownAuthorTickets += 1;
      }
    }

    const shares = Array.from(counts.entries())
      .map(([author, tickets]) => ({
        author,
        tickets,
        proportion: totalTickets === 0 ? 0 : tickets / totalTickets,
        proportionPercent: totalTickets === 0 ? 0 : (tickets / totalTickets) * 100,
      }))
      .sort(
        (left, right) => right.tickets - left.tickets || left.author.localeCompare(right.author)
      );

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: shares.length,
      matched: shares.map((item) => ({ item, evidence: this.buildEvidence(item, totalTickets) })),
      unmatched: [],
      summary: {
        authors: shares.length,
        totalTickets,
        unknownAuthorTickets,
        topAuthor: shares[0]?.author,
        topAuthorPercent: shares[0]?.proportionPercent,
      },
    });
  }

  private buildEvidence(
    item: IssueAuthorProportion,
    totalTickets: number
  ): DetectionMatch<IssueAuthorProportion>['evidence'] {
    return {
      description: `${item.author} created ${item.tickets} of ${totalTickets} tickets (${item.proportionPercent.toFixed(2)}%)`,
      details: {
        tickets: item.tickets,
        proportion: item.proportion,
        proportionPercent: item.proportionPercent,
      },
    };
  }
}
