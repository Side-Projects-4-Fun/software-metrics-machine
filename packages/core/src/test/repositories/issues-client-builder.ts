import type { IssuesClient } from '../../providers/issues-client';

export class IssuesClientBuilder {
  build(): IssuesClient {
    return {
      provider: 'jira',
      fetchIssues: async () => [],
      fetchComments: async () => [],
    };
  }
}
