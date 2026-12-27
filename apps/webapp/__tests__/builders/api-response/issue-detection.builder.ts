import type { Issue, IssueDetectionReport } from '@/server/api/issues';

function buildMatch(index: number): IssueDetectionReport<Issue>['matched'][number] {
  const number = index + 1;
  return {
    item: {
      id: `${10000 + number}`,
      key: `SMM-${number}`,
      title: `Issue ${number}`,
      description: `Given context ${number}, when action happens, then outcome follows.`,
      status: 'In Progress',
      author: 'alice',
      createdAt: '2026-01-05T10:00:00Z',
      labels: ['feature'],
      provider: 'jira',
      url: `https://jira.example.com/browse/SMM-${number}`,
    },
    evidence: {
      description: `Issue ${number} follows BDD style.`,
      patternId: 'bdd:given-when-then',
    },
  };
}

const defaultMatched: IssueDetectionReport<Issue>['matched'] = [
  {
    item: {
      id: '10001',
      key: 'SMM-1',
      title: 'Add checkout flow',
      description: 'Given a cart, when checkout starts, then an order is created.',
      status: 'In Progress',
      author: 'alice',
      createdAt: '2026-01-05T10:00:00Z',
      labels: ['feature'],
      provider: 'jira',
      url: 'https://jira.example.com/browse/SMM-1',
    },
    evidence: {
      description: 'Description includes Given, When, and Then clauses.',
      patternId: 'bdd:given-when-then',
    },
  },
];

const defaultUnmatched: Issue[] = [
  {
    id: '10002',
    key: 'SMM-2',
    title: 'Fix payment retry',
    description: 'Retry failed payment attempts.',
    status: 'Done',
    author: 'bob',
    createdAt: '2026-01-03T09:00:00Z',
    labels: ['bug'],
    provider: 'jira',
    url: 'https://jira.example.com/browse/SMM-2',
  },
];

export class IssueDetectionBuilder {
  private data: IssueDetectionReport<Issue> = {
    detectorId: 'issue-bdd-style',
    namespace: 'issue',
    total: 2,
    matchedCount: 1,
    unmatchedCount: 1,
    matchRate: 0.5,
    matchPercent: 50,
    matched: defaultMatched,
    unmatched: defaultUnmatched,
    summary: { bddIssues: 1, nonBddIssues: 1 },
  };

  withDetectorId(detectorId: string): this {
    this.data = { ...this.data, detectorId };
    return this;
  }

  withMatched(matched: IssueDetectionReport<Issue>['matched']): this {
    const total = matched.length + this.data.unmatched.length;
    const ratio = total > 0 ? matched.length / total : Number.NaN;
    this.data = {
      ...this.data,
      total,
      matchedCount: matched.length,
      unmatchedCount: this.data.unmatched.length,
      matchRate: ratio,
      matchPercent: ratio * 100,
      matched,
    };
    return this;
  }

  withMatchedCount(count: number): this {
    this.data = { ...this.data, unmatched: [] };
    return this.withMatched(Array.from({ length: count }, (_, index) => buildMatch(index)));
  }

  withNoMatches(): this {
    this.data = {
      ...this.data,
      total: 2,
      matchedCount: 0,
      unmatchedCount: 2,
      matchRate: 0,
      matchPercent: 0,
      matched: [],
      unmatched: [defaultUnmatched[0], defaultUnmatched[0]],
    };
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
      summary: { bddIssues: 0, nonBddIssues: 0 },
    };
    return this;
  }

  build(): IssueDetectionReport<Issue> {
    return {
      ...this.data,
      matched: this.data.matched.map((match) => ({
        ...match,
        item: { ...match.item, labels: match.item.labels ? [...match.item.labels] : undefined },
        evidence: { ...match.evidence },
      })),
      unmatched: this.data.unmatched.map((item) => ({
        ...item,
        labels: item.labels ? [...item.labels] : undefined,
      })),
      ...(this.data.summary ? { summary: { ...this.data.summary } } : {}),
    };
  }
}
