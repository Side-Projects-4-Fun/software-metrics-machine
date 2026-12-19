import {
  buildDetectionReport,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
} from '../../../detectors';
import type { Commit } from '../../../domain-types';

export interface TicketReference {
  key: string;
  tokens: string[];
}

export interface CommitTicketLinkageInput {
  commits: Commit[];
  tickets: TicketReference[];
}

export interface CommitTicketReference {
  hash: string;
  subject: string;
  author: string;
  timestamp?: string;
  ticketKeys: string[];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toReferencePattern(token: string): RegExp {
  const escaped = escapeRegex(token);

  if (token.startsWith('#')) {
    return new RegExp(`${escaped}(?![0-9])`, 'i');
  }

  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i');
}

function toTimestamp(timestamp: string | Date): string | undefined {
  if (timestamp instanceof Date) {
    return timestamp.toISOString();
  }

  return typeof timestamp === 'string' ? timestamp : undefined;
}

export class CommitTicketLinkageDetector implements Detector<
  CommitTicketReference,
  CommitTicketLinkageInput
> {
  readonly id = 'issue-commit-ticket-linkage';
  readonly namespace = 'issue' as const;
  readonly description =
    'Commits whose message references a ticket in the configured ticketing system.';

  detect(input: CommitTicketLinkageInput): DetectionReport<CommitTicketReference> {
    const matchers = input.tickets.map((ticket) => ({
      key: ticket.key,
      patterns: ticket.tokens.map(toReferencePattern),
    }));
    const analyzed = input.commits.map((commit) => this.toReference(commit, matchers));
    const matched = analyzed.filter((item) => item.ticketKeys.length > 0);
    const unmatched = analyzed.filter((item) => item.ticketKeys.length === 0);
    const ticketLinkCounts = this.countByTicket(matched);
    const totalCommits = analyzed.length;
    const linkedCommits = matched.length;

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: totalCommits,
      matched: matched.map((item) => ({ item, evidence: this.buildEvidence(item) })),
      unmatched,
      summary: {
        totalCommits,
        linkedCommits,
        unlinkedCommits: unmatched.length,
        linkedPercent:
          totalCommits === 0
            ? Number.NaN
            : Math.round((linkedCommits / totalCommits) * 10000) / 100,
        ticketLinkCounts,
        linkedTickets: Object.keys(ticketLinkCounts),
      },
    });
  }

  private toReference(
    commit: Commit,
    matchers: Array<{ key: string; patterns: RegExp[] }>
  ): CommitTicketReference {
    const text = `${commit.subject ?? ''}\n${commit.msg ?? ''}`;
    const ticketKeys = matchers
      .filter((matcher) => matcher.patterns.some((pattern) => pattern.test(text)))
      .map((matcher) => matcher.key);

    return {
      hash: commit.hash,
      subject: commit.subject ?? '',
      author: commit.author,
      timestamp: toTimestamp(commit.timestamp),
      ticketKeys,
    };
  }

  private countByTicket(items: CommitTicketReference[]): Record<string, number> {
    const counts: Record<string, number> = {};

    for (const item of items) {
      for (const key of item.ticketKeys) {
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }

    return counts;
  }

  private buildEvidence(
    item: CommitTicketReference
  ): DetectionMatch<CommitTicketReference>['evidence'] {
    return {
      description: `${item.hash} references ${item.ticketKeys.join(', ')}`,
      details: {
        subject: item.subject,
        author: item.author,
        ticketKeys: item.ticketKeys,
      },
    };
  }
}
