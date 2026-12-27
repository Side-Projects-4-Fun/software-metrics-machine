import type { IssueAuthorProportion, IssueDetectionReport } from '@/server/api/issues';

export class IssueAuthorProportionBuilder {
  private data: IssueDetectionReport<IssueAuthorProportion> = {
    detectorId: 'issue-author-proportion',
    namespace: 'issue',
    total: 2,
    matchedCount: 2,
    unmatchedCount: 0,
    matchRate: 1,
    matchPercent: 100,
    matched: [
      {
        item: { author: 'alice', tickets: 3, proportion: 0.6, proportionPercent: 60 },
        evidence: { description: 'alice authored 3 issues.' },
      },
      {
        item: { author: 'bob', tickets: 2, proportion: 0.4, proportionPercent: 40 },
        evidence: { description: 'bob authored 2 issues.' },
      },
    ],
    unmatched: [],
    summary: {
      authors: 2,
      totalTickets: 5,
      unknownAuthorTickets: 0,
      topAuthor: 'alice',
      topAuthorPercent: 60,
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
        authors: 0,
        totalTickets: 0,
        unknownAuthorTickets: 0,
      },
    };
    return this;
  }

  build(): IssueDetectionReport<IssueAuthorProportion> {
    return {
      ...this.data,
      matched: this.data.matched.map((match) => ({
        ...match,
        item: { ...match.item },
        evidence: { ...match.evidence },
      })),
      unmatched: this.data.unmatched.map((item) => ({ ...item })),
      ...(this.data.summary ? { summary: { ...this.data.summary } } : {}),
    };
  }
}
