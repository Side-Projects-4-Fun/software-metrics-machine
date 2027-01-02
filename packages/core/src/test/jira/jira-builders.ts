export class JiraIssueJsonResponseBuilder {
  private key = 'PROJ-1';
  private fieldOverrides: Record<string, unknown> = {};

  withKey(key: string): this {
    this.key = key;
    return this;
  }

  withField(name: string, value: unknown): this {
    this.fieldOverrides[name] = value;
    return this;
  }

  build(): Record<string, unknown> {
    return {
      key: this.key,
      fields: {
        summary: `Summary ${this.key}`,
        status: { name: 'Done' },
        created: '2026-05-01T10:00:00.000Z',
        updated: '2026-05-02T11:00:00.000Z',
        assignee: { displayName: 'Alice' },
        creator: { displayName: 'Bob' },
        labels: ['backend'],
        ...this.fieldOverrides,
      },
    };
  }
}

export class JiraIssueBatchBuilder {
  private count = 1;
  private startNumber = 1;

  withCount(count: number): this {
    this.count = count;
    return this;
  }

  withStartNumber(startNumber: number): this {
    this.startNumber = startNumber;
    return this;
  }

  build(): Record<string, unknown>[] {
    return Array.from({ length: this.count }, (_, index) =>
      new JiraIssueJsonResponseBuilder().withKey(`PROJ-${this.startNumber + index}`).build()
    );
  }
}
