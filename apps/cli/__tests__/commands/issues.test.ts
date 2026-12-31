import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from 'commander';
import { commands } from '../../src';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  createFetchRepository: vi.fn(),
  getIssues: vi.fn(),
  getComments: vi.fn(),
  fetchIssues: vi.fn(),
  fetchComments: vi.fn(),
  createCommitTicketLinkage: vi.fn(),
}));

vi.mock('@smmachine/core/domain/issues/factories/issues-factory', () => ({
  IssuesFactory: {
    create: mocks.create,
    createFetchRepository: mocks.createFetchRepository,
  },
}));

vi.mock('@smmachine/core', async () => {
  const actual = await vi.importActual('@smmachine/core');
  return {
    ...actual,
    CommitTicketLinkageFactory: {
      create: mocks.createCommitTicketLinkage,
    },
  };
});

describe('cli: Issues Commands', () => {
  let program: Command;
  let consoleSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;

  const getOutput = () =>
    consoleSpy.mock.calls
      .flat()
      .filter((value: unknown): value is string => typeof value === 'string')
      .join('\n');

  beforeEach(() => {
    vi.stubEnv('SMM_STORE_DATA_AT', '/tmp');
    vi.stubEnv('OWNER_REPO_GIT_PROVIDER', 'github');
    vi.stubEnv('OWNER_REPO_GITHUB_TOKEN', 'fake-token');
    vi.stubEnv('OWNER_REPO_GIT_REPOSITORY_PATH', '/tmp/repo');

    mocks.getIssues.mockResolvedValue([{ id: 'ISSUE-1' }]);
    mocks.getComments.mockResolvedValue([{ id: 'comment-1' }]);
    mocks.fetchIssues.mockResolvedValue([{ id: 'ISSUE-1' }]);
    mocks.fetchComments.mockResolvedValue([{ id: 'comment-1' }]);
    mocks.createCommitTicketLinkage.mockReset();
    mocks.create.mockReturnValue({
      provider: 'jira',
      issuesRepository: {
        provider: 'jira',
        getIssues: mocks.getIssues,
        getComments: mocks.getComments,
      },
    });
    mocks.createFetchRepository.mockReturnValue({
      provider: 'jira',
      fetchIssues: mocks.fetchIssues,
      fetchComments: mocks.fetchComments,
    });

    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    exitSpy = vi.spyOn(process, 'exit').mockImplementation((code?: number) => {
      throw new Error(`process.exit(${code ?? 0})`);
    });

    program = commands();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    exitSpy.mockRestore();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('command registration', () => {
    it('registers the issues group and removes the jira group', () => {
      const names = program.commands.map((command) => command.name());

      expect(names).toContain('issues');
      expect(names).not.toContain('jira');
    });

    it('does not register fetch-changelog', () => {
      const issues = program.commands.find((command) => command.name() === 'issues');
      const subcommands = (issues?.commands ?? []).map((command) => command.name());

      expect(subcommands).toContain('fetch');
      expect(subcommands).toContain('fetch-comments');
      expect(subcommands).not.toContain('fetch-changelog');
    });
  });

  describe('issues fetch', () => {
    it('forwards all filters to IssuesFetchRepository.fetchIssues', async () => {
      await program.parseAsync(
        [
          'issues',
          'fetch',
          '--force',
          '--update',
          '--start-date',
          '2026-01-01',
          '--end-date',
          '2026-01-31',
          '--status',
          'In Progress',
          '--label',
          'bug,backend',
        ],
        { from: 'user' }
      );

      expect(mocks.fetchIssues).toHaveBeenCalledWith({
        forceRefresh: true,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        status: 'In Progress',
        labels: ['bug', 'backend'],
        incrementalUpdate: true,
      });
    });

    it('passes through default values when no options are provided', async () => {
      await program.parseAsync(['issues', 'fetch'], { from: 'user' });

      expect(mocks.fetchIssues).toHaveBeenCalledWith({
        forceRefresh: undefined,
        startDate: undefined,
        endDate: undefined,
        status: undefined,
        labels: undefined,
        incrementalUpdate: undefined,
      });
    });

    it('prints the fetched count and provider in text output', async () => {
      mocks.fetchIssues.mockResolvedValueOnce([
        { id: 'ISSUE-1' },
        { id: 'ISSUE-2' },
        { id: 'ISSUE-3' },
      ]);

      await program.parseAsync(['issues', 'fetch'], { from: 'user' });

      const output = getOutput();

      expect(output).toContain('🔄 Fetching issues from Jira...');
      expect(output).toContain('✅ Fetched 3 issues from Jira');
    });

    it('labels the provider as GitHub when configured', async () => {
      mocks.createFetchRepository.mockReturnValue({
        provider: 'github',
        fetchIssues: mocks.fetchIssues,
        fetchComments: mocks.fetchComments,
      });

      await program.parseAsync(['issues', 'fetch'], { from: 'user' });

      expect(getOutput()).toContain('✅ Fetched 1 issues from GitHub');
    });

    it('labels the file-backed provider as Jira CSV', async () => {
      mocks.createFetchRepository.mockReturnValue({
        provider: 'jira-csv',
        fetchIssues: mocks.fetchIssues,
        fetchComments: mocks.fetchComments,
      });

      await program.parseAsync(['issues', 'fetch'], { from: 'user' });

      expect(getOutput()).toContain('✅ Fetched 1 issues from Jira CSV');
    });

    it('prints issues as JSON when --output json is provided', async () => {
      await program.parseAsync(['issues', 'fetch', '--output', 'json'], { from: 'user' });

      const jsonLine = consoleSpy.mock.calls
        .map((call) => call[0])
        .find((value): value is string => typeof value === 'string' && value.startsWith('['));
      expect(jsonLine).toBeDefined();

      const parsed = JSON.parse(jsonLine!);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].id).toBe('ISSUE-1');
    });
  });

  describe('issues fetch-comments', () => {
    it('forwards --issue when provided', async () => {
      await program.parseAsync(['issues', 'fetch-comments', '--issue', 'PROJ-1'], {
        from: 'user',
      });

      expect(mocks.fetchComments).toHaveBeenCalledWith({
        issueKey: 'PROJ-1',
        startDate: undefined,
        endDate: undefined,
        forceRefresh: undefined,
        incrementalUpdate: undefined,
      });
    });

    it('warns and fetches all comments when neither --issue nor a window is given', async () => {
      await program.parseAsync(['issues', 'fetch-comments'], { from: 'user' });

      expect(mocks.fetchComments).toHaveBeenCalledWith({
        issueKey: undefined,
        startDate: undefined,
        endDate: undefined,
        forceRefresh: undefined,
        incrementalUpdate: undefined,
      });
      expect(getOutput()).toContain('fetching all comments can be slow on Jira');
    });

    it('does not warn when a date window is provided', async () => {
      await program.parseAsync(
        ['issues', 'fetch-comments', '--start-date', '2026-05-01', '--end-date', '2026-05-31'],
        { from: 'user' }
      );

      expect(getOutput()).not.toContain('fetching all comments can be slow on Jira');
    });

    it('prints the fetched comment count', async () => {
      mocks.fetchComments.mockResolvedValueOnce([{ id: 'comment-1' }, { id: 'comment-2' }]);

      await program.parseAsync(['issues', 'fetch-comments', '--issue', 'PROJ-1'], {
        from: 'user',
      });

      expect(getOutput()).toContain('✅ Fetched 2 comments from Jira');
    });
  });

  describe('issues detect bdd-style', () => {
    it('forwards filters and prints the BDD split', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'Login',
          description: 'Given a user When they log in Then they see the dashboard',
          status: 'open',
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: '2',
          key: 'PROJ-2',
          title: 'Bug',
          description: 'Plain bug report',
          status: 'open',
          createdAt: '2026-01-02T00:00:00Z',
        },
      ]);

      await program.parseAsync(
        ['issues', 'detect', 'bdd-style', '--status', 'open', '--label', 'bug,backend'],
        { from: 'user' }
      );

      expect(mocks.getIssues).toHaveBeenCalledWith({
        startDate: undefined,
        endDate: undefined,
        status: 'open',
        labels: ['bug', 'backend'],
      });

      const output = getOutput();
      expect(output).toContain('BDD Style Issues');
      expect(output).toContain('BDD issues');
      expect(output).toContain('PROJ-1: Login');
      expect(output).toContain('PROJ-2: Bug');
    });
  });

  describe('issues detect author-proportion', () => {
    it('prints the author proportions', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'A',
          status: 'open',
          createdAt: '2026-01-01T00:00:00Z',
          author: 'Alice',
        },
        {
          id: '2',
          key: 'PROJ-2',
          title: 'B',
          status: 'open',
          createdAt: '2026-01-02T00:00:00Z',
          author: 'Alice',
        },
        {
          id: '3',
          key: 'PROJ-3',
          title: 'C',
          status: 'open',
          createdAt: '2026-01-03T00:00:00Z',
          author: 'Bob',
        },
      ]);

      await program.parseAsync(['issues', 'detect', 'author-proportion'], { from: 'user' });

      const output = getOutput();
      expect(output).toContain('Ticket Author Proportion');
      expect(output).toContain('Alice: 2 tickets (66.67%)');
      expect(output).toContain('Bob: 1 tickets (33.33%)');
    });
  });

  describe('issues detect commit-ticket-linkage', () => {
    it('prints the linkage summary', async () => {
      mocks.createCommitTicketLinkage.mockReturnValue({
        detectCommitTicketLinkage: vi.fn().mockResolvedValue({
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
                hash: 'abc123',
                subject: 'PROJ-1 fix',
                author: 'Alice',
                ticketKeys: ['PROJ-1'],
              },
              evidence: { description: 'abc123 references PROJ-1' },
            },
          ],
          unmatched: [{ hash: 'def456', subject: 'Chore', author: 'Bob', ticketKeys: [] }],
          summary: {
            totalCommits: 2,
            linkedCommits: 1,
            unlinkedCommits: 1,
            linkedPercent: 50,
            ticketLinkCounts: { 'PROJ-1': 1 },
          },
        }),
      });

      await program.parseAsync(['issues', 'detect', 'commit-ticket-linkage'], { from: 'user' });

      expect(mocks.createCommitTicketLinkage).toHaveBeenCalledTimes(1);
      const output = getOutput();
      expect(output).toContain('Commit Ticket Linkage');
      expect(output).toContain('Commits analyzed: 2');
      expect(output).toContain('Commits referencing tickets: 1');
      expect(output).toContain('Commits without tickets: 1');
      expect(output).toContain('Linked proportion: 50.00%');
      expect(output).toContain('Commits per ticket:');
      expect(output).toContain('- PROJ-1: 1');
      expect(output).toContain('- abc123 [PROJ-1]');
    });

    it('prints the report as JSON when --output json is provided', async () => {
      mocks.createCommitTicketLinkage.mockReturnValue({
        detectCommitTicketLinkage: vi.fn().mockResolvedValue({
          detectorId: 'issue-commit-ticket-linkage',
          namespace: 'issue',
          total: 1,
          matchedCount: 0,
          unmatchedCount: 1,
          matchRate: 0,
          matchPercent: 0,
          matched: [],
          unmatched: [{ hash: 'def456', subject: 'Chore', author: 'Bob', ticketKeys: [] }],
          summary: {
            totalCommits: 1,
            linkedCommits: 0,
            unlinkedCommits: 1,
            linkedPercent: 0,
            ticketLinkCounts: {},
          },
        }),
      });

      await program.parseAsync(['issues', 'detect', 'commit-ticket-linkage', '--output', 'json'], {
        from: 'user',
      });

      expect(getOutput()).toContain('"detectorId": "issue-commit-ticket-linkage"');
      expect(getOutput()).toContain('"linkedPercent": 0');
    });
  });

  describe('issues detect spike-proportion', () => {
    it('prints the spike share and matched spike tickets', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'Spike: evaluate cache library',
          status: 'open',
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: '2',
          key: 'PROJ-2',
          title: 'Add checkout flow',
          status: 'open',
          createdAt: '2026-01-02T00:00:00Z',
        },
      ]);

      await program.parseAsync(['issues', 'detect', 'spike-proportion'], { from: 'user' });

      const output = getOutput();
      expect(output).toContain('Spike Ticket Proportion');
      expect(output).toContain('Tickets: 2');
      expect(output).toContain('Spike tickets: 1');
      expect(output).toContain('Non-spike tickets: 1');
      expect(output).toContain('Spike share: 50.00%');
      expect(output).toContain('- PROJ-1: Spike: evaluate cache library');
    });

    it('prints the report as JSON when --output json is provided', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'Spike: evaluate cache library',
          status: 'open',
          createdAt: '2026-01-01T00:00:00Z',
        },
      ]);

      await program.parseAsync(['issues', 'detect', 'spike-proportion', '--output', 'json'], {
        from: 'user',
      });

      expect(getOutput()).toContain('"detectorId": "issue-spike-proportion"');
      expect(getOutput()).toContain('"spikeTickets": 1');
    });
  });

  describe('issues detect bug-ratio', () => {
    it('prints the bug share and matched bug tickets', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'Fix bug in checkout',
          status: 'open',
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: '2',
          key: 'PROJ-2',
          title: 'Refine cart logic',
          labels: ['bug'],
          status: 'open',
          createdAt: '2026-01-02T00:00:00Z',
        },
        {
          id: '3',
          key: 'PROJ-3',
          title: 'Add search',
          status: 'open',
          createdAt: '2026-01-03T00:00:00Z',
        },
      ]);

      await program.parseAsync(['issues', 'detect', 'bug-ratio'], { from: 'user' });

      const output = getOutput();
      expect(output).toContain('Bug Ticket Ratio');
      expect(output).toContain('Tickets: 3');
      expect(output).toContain('Bug tickets: 2');
      expect(output).toContain('Non-bug tickets: 1');
      expect(output).toContain('Bug ratio: 66.67%');
      expect(output).toContain('- PROJ-1: Fix bug in checkout');
      expect(output).toContain('- PROJ-2: Refine cart logic');
    });

    it('prints the report as JSON when --output json is provided', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'Fix bug in checkout',
          status: 'open',
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: '2',
          key: 'PROJ-2',
          title: 'Add search',
          status: 'open',
          createdAt: '2026-01-02T00:00:00Z',
        },
        {
          id: '3',
          key: 'PROJ-3',
          title: 'Update dependencies',
          status: 'open',
          createdAt: '2026-01-03T00:00:00Z',
        },
      ]);

      await program.parseAsync(['issues', 'detect', 'bug-ratio', '--output', 'json'], {
        from: 'user',
      });

      const output = getOutput();
      expect(output).toContain('"detectorId": "issue-bug-ratio"');
      expect(output).toContain('"matchPercent": 33.33');
      expect(output).toContain('"bugTickets": 1');
    });

    it('forwards issue filters to the repository', async () => {
      mocks.getIssues.mockResolvedValueOnce([]);

      await program.parseAsync(
        [
          'issues',
          'detect',
          'bug-ratio',
          '--start-date',
          '2026-01-01',
          '--end-date',
          '2026-01-31',
          '--status',
          'open',
          '--label',
          'bug,backend',
        ],
        { from: 'user' }
      );

      expect(mocks.getIssues).toHaveBeenCalledWith({
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        status: 'open',
        labels: ['bug', 'backend'],
      });
    });
  });

  describe('issues detect scope-updates', () => {
    it('prints updated tickets and the updated share', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'Add checkout validation',
          status: 'open',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-15T00:00:00.000Z',
        },
        {
          id: '2',
          key: 'PROJ-2',
          title: 'Document setup',
          status: 'open',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: '3',
          key: 'PROJ-3',
          title: 'Refine metrics',
          status: 'open',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ]);

      await program.parseAsync(['issues', 'detect', 'scope-updates'], { from: 'user' });

      const output = getOutput();
      expect(output).toContain('Ticket Updates After Creation');
      expect(output).toContain('Tickets: 3');
      expect(output).toContain('Updated after creation: 1');
      expect(output).toContain('Not updated after creation: 1');
      expect(output).toContain('Unknown update status: 1');
      expect(output).toContain('Updated share: 33.33%');
      expect(output).toContain('- PROJ-1: Add checkout validation');
      expect(output).toContain('Created: 2026-01-01T00:00:00.000Z');
      expect(output).toContain('Last updated: 2026-01-15T00:00:00.000Z');
    });

    it('prints the report as JSON when --output json is provided', async () => {
      mocks.getIssues.mockResolvedValueOnce([
        {
          id: '1',
          key: 'PROJ-1',
          title: 'Add checkout validation',
          status: 'open',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-15T00:00:00.000Z',
        },
      ]);

      await program.parseAsync(['issues', 'detect', 'scope-updates', '--output', 'json'], {
        from: 'user',
      });

      const output = getOutput();
      expect(output).toContain('"detectorId": "issue-scope-updates"');
      expect(output).toContain('"ticketsUpdatedAfterCreation": 1');
      expect(output).toContain('"daysAfterCreation": 14');
    });

    it('forwards issue filters to the repository', async () => {
      mocks.getIssues.mockResolvedValueOnce([]);

      await program.parseAsync(
        [
          'issues',
          'detect',
          'scope-updates',
          '--start-date',
          '2026-01-01',
          '--end-date',
          '2026-01-31',
          '--status',
          'open',
          '--label',
          'bug,backend',
        ],
        { from: 'user' }
      );

      expect(mocks.getIssues).toHaveBeenCalledWith({
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        status: 'open',
        labels: ['bug', 'backend'],
      });
    });
  });
});
