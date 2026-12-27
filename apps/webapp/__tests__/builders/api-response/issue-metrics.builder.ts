import type { Issue, IssueMetricsResponse, IssueProvider } from '@/server/api/issues';

function buildIssue(index: number): Issue {
  const number = index + 1;
  return {
    id: `${10000 + number}`,
    key: `SMM-${number}`,
    title: `Issue ${number}`,
    description: `Description for issue ${number}`,
    status: number % 2 === 0 ? 'Done' : 'In Progress',
    assignee: 'alice',
    author: 'alice',
    createdAt: '2026-01-05T10:00:00Z',
    labels: ['feature'],
    provider: 'jira',
    url: `https://jira.example.com/browse/SMM-${number}`,
  };
}

export class IssueMetricsBuilder {
  private data: IssueMetricsResponse = {
    provider: 'jira',
    totalIssues: 2,
    issues: [
      {
        id: '10001',
        key: 'SMM-1',
        title: 'Add checkout flow',
        description: 'Given a cart, when checkout starts, then an order is created.',
        status: 'In Progress',
        assignee: 'alice',
        author: 'alice',
        createdAt: '2026-01-05T10:00:00Z',
        labels: ['feature'],
        provider: 'jira',
        url: 'https://jira.example.com/browse/SMM-1',
      },
      {
        id: '10002',
        key: 'SMM-2',
        title: 'Fix payment retry',
        description: 'Retry failed payment attempts.',
        status: 'Done',
        assignee: 'bob',
        author: 'bob',
        createdAt: '2026-01-03T09:00:00Z',
        labels: ['bug', 'payments'],
        provider: 'jira',
        url: 'https://jira.example.com/browse/SMM-2',
      },
    ],
  };

  withProvider(provider: IssueProvider): this {
    this.data.provider = provider;
    return this;
  }

  withTotalIssues(totalIssues: number): this {
    this.data.totalIssues = totalIssues;
    return this;
  }

  withIssues(issues: Issue[]): this {
    this.data.issues = issues;
    this.data.totalIssues = issues.length;
    return this;
  }

  withIssueCount(count: number): this {
    this.data = {
      ...this.data,
      totalIssues: count,
      issues: Array.from({ length: count }, (_, index) => buildIssue(index)),
    };
    return this;
  }

  withUnassignedIssue(): this {
    this.data = {
      ...this.data,
      issues: this.data.issues.map((issue, index) =>
        index === 0 ? { ...issue, author: undefined, assignee: undefined } : issue
      ),
    };
    return this;
  }

  withEmpty(): this {
    this.data = { ...this.data, totalIssues: 0, issues: [] };
    return this;
  }

  build(): IssueMetricsResponse {
    return {
      ...this.data,
      issues: this.data.issues.map((issue) => ({
        ...issue,
        labels: issue.labels ? [...issue.labels] : undefined,
      })),
    };
  }
}
