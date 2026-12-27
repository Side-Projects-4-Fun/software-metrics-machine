import type { CommitTicketReference, IssueDetectionReport } from '@/server/api/issues';

function cloneSummary(summary: Record<string, unknown>): Record<string, unknown> {
  const ticketLinkCounts = summary.ticketLinkCounts;
  const linkedTickets = summary.linkedTickets;
  return {
    ...summary,
    ...(typeof ticketLinkCounts === 'object' && ticketLinkCounts !== null
      ? { ticketLinkCounts: { ...(ticketLinkCounts as Record<string, number>) } }
      : {}),
    ...(Array.isArray(linkedTickets) ? { linkedTickets: [...linkedTickets] } : {}),
  };
}

export class CommitTicketLinkageBuilder {
  private data: IssueDetectionReport<CommitTicketReference> = {
    detectorId: 'issue-commit-ticket-linkage',
    namespace: 'issue',
    total: 2,
    matchedCount: 1,
    unmatchedCount: 1,
    matchRate: 0.5,
    matchPercent: 50,
    matched: [
      {
        item: {
          hash: 'a1b2c3d4e5f6',
          subject: 'SMM-1 add checkout flow',
          author: 'alice',
          timestamp: '2026-01-05T10:00:00Z',
          ticketKeys: ['SMM-1'],
        },
        evidence: {
          description: 'Commit message references SMM-1.',
          captures: { ticket: 'SMM-1' },
        },
      },
    ],
    unmatched: [
      {
        hash: 'deadbeef1234',
        subject: 'chore: tidy up',
        author: 'bob',
        timestamp: '2026-01-04T10:00:00Z',
        ticketKeys: [],
      },
    ],
    summary: {
      totalCommits: 2,
      linkedCommits: 1,
      unlinkedCommits: 1,
      linkedPercent: 50,
      ticketLinkCounts: { 'SMM-1': 1 },
      linkedTickets: ['SMM-1'],
    },
  };

  withSummary(overrides: Record<string, unknown>): this {
    this.data = { ...this.data, summary: { ...this.data.summary, ...overrides } };
    return this;
  }

  withEmpty(): this {
    this.data = {
      ...this.data,
      total: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: Number.NaN,
      matchPercent: Number.NaN,
      matched: [],
      unmatched: [],
      summary: {
        totalCommits: 0,
        linkedCommits: 0,
        unlinkedCommits: 0,
        linkedPercent: Number.NaN,
        ticketLinkCounts: {},
        linkedTickets: [],
      },
    };
    return this;
  }

  build(): IssueDetectionReport<CommitTicketReference> {
    return {
      ...this.data,
      matched: this.data.matched.map((match) => ({
        ...match,
        item: { ...match.item, ticketKeys: [...match.item.ticketKeys] },
        evidence: { ...match.evidence },
      })),
      unmatched: this.data.unmatched.map((item) => ({
        ...item,
        ticketKeys: [...item.ticketKeys],
      })),
      ...(this.data.summary ? { summary: cloneSummary(this.data.summary) } : {}),
    };
  }
}
