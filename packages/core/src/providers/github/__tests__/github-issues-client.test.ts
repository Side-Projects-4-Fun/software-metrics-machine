import { vi, describe, it, expect, beforeEach, afterEach, type MockInstance } from 'vitest';
import axios from 'axios';
import type { AxiosInstance } from 'axios';
import { GitHubIssuesClient } from '../github-issues-client';
import { GitHubRateLimitManager } from '../github-rate-limit-manager';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';
import {
  GitHubIssueBatchBuilder,
  GitHubIssueCommentJsonResponseBuilder,
  GitHubIssueJsonResponseBuilder,
} from '../../../test/github/github-builders';

describe('GitHubIssuesClient', () => {
  let client: GitHubIssuesClient;
  let getMock: MockInstance;
  const logger = new MockLoggerBuilder().build();

  beforeEach(() => {
    const instance: AxiosInstance = axios.create();
    getMock = vi.spyOn(instance, 'get');
    vi.spyOn(axios, 'create').mockReturnValue(instance);
    client = new GitHubIssuesClient(
      'token',
      'owner',
      'repo',
      new GitHubRateLimitManager(logger),
      logger
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('fetchIssues', () => {
    it('maps GitHub issues to the domain shape', async () => {
      getMock.mockResolvedValueOnce({ data: [new GitHubIssueJsonResponseBuilder().build()] });

      const issues = await client.fetchIssues();

      expect(issues).toEqual([
        {
          id: '1',
          key: '10',
          title: 'Fix the bug',
          description: 'Body',
          status: 'open',
          assignee: 'alice',
          author: 'bob',
          createdAt: '2026-05-01T10:00:00.000Z',
          labels: ['bug', 'backend'],
          provider: 'github',
          url: 'https://github.com/owner/repo/issues/10',
          updatedAt: '2026-05-02T10:00:00.000Z',
          closedAt: undefined,
        },
      ]);
    });

    it('requests the API version that exposes issue field values', () => {
      expect(axios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-GitHub-Api-Version': '2026-03-10' }),
        })
      );
    });

    it('maps story points from the default Effort issue field', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder()
            .withIssueFieldValues([
              {
                issue_field_id: 1416532,
                issue_field_name: 'Priority',
                node_id: 'IFSS_PRIORITY',
                data_type: 'single_select',
                value: 1,
                single_select_option: { id: 1, name: 'Urgent', color: 'red' },
              },
              {
                issue_field_id: 1416535,
                issue_field_name: 'Effort',
                node_id: 'IFSS_EFFORT',
                data_type: 'single_select',
                value: 2,
                single_select_option: { id: 2, name: 'Medium', color: 'yellow' },
              },
            ])
            .build(),
        ],
      });

      const issues = await client.fetchIssues();

      expect(issues[0].storyPoints).toBe('Medium');
    });

    it('maps story points from a configured number issue field name', async () => {
      const configuredClient = new GitHubIssuesClient(
        'token',
        'owner',
        'repo',
        new GitHubRateLimitManager(logger),
        logger,
        'Story Points'
      );
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder()
            .withIssueFieldValues([
              {
                issue_field_id: 1416535,
                issue_field_name: 'Effort',
                node_id: 'IFN_EFFORT',
                data_type: 'number',
                value: 3,
              },
              {
                issue_field_id: 1416536,
                issue_field_name: 'Story Points',
                node_id: 'IFN_POINTS',
                data_type: 'number',
                value: 8,
              },
            ])
            .build(),
        ],
      });

      const issues = await configuredClient.fetchIssues();

      expect(configuredClient.storyPointsField).toBe('Story Points');
      expect(issues[0].storyPoints).toBe(8);
    });

    it('maps text issue field values as strings', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder()
            .withIssueFieldValues([
              {
                issue_field_id: 1416535,
                issue_field_name: 'Effort',
                node_id: 'IFT_EFFORT',
                data_type: 'text',
                value: '5',
              },
            ])
            .build(),
        ],
      });

      const issues = await client.fetchIssues();

      expect(issues[0].storyPoints).toBe('5');
    });

    it('leaves story points undefined when the field is absent or has no value', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder()
            .withIssueFieldValues([
              {
                issue_field_id: 1416535,
                issue_field_name: 'Effort',
                node_id: 'IFN_EFFORT',
                data_type: 'number',
                value: null,
              },
            ])
            .build(),
          new GitHubIssueJsonResponseBuilder()
            .withId(2)
            .withNumber(11)
            .withIssueFieldValues([
              {
                issue_field_id: 1416535,
                issue_field_name: 'Other',
                node_id: 'IFN_OTHER',
                data_type: 'number',
                value: 5,
              },
            ])
            .build(),
        ],
      });

      const issues = await client.fetchIssues();

      expect(issues[0].storyPoints).toBeUndefined();
      expect(issues[1].storyPoints).toBeUndefined();
    });

    it('filters out pull requests returned by the issues endpoint', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder().build(),
          new GitHubIssueJsonResponseBuilder().withId(2).withNumber(11).asPullRequest().build(),
        ],
      });

      const issues = await client.fetchIssues();

      expect(issues).toHaveLength(1);
      expect(issues[0].key).toBe('10');
    });

    it('passes state, label, since and pagination parameters', async () => {
      getMock.mockResolvedValueOnce({ data: [] });

      await client.fetchIssues({
        status: 'closed',
        labels: ['bug', 'backend'],
        startDate: '2026-05-01T00:00:00.000Z',
      });

      expect(getMock).toHaveBeenCalledWith(
        '/repos/owner/repo/issues',
        expect.objectContaining({
          params: expect.objectContaining({
            state: 'closed',
            labels: 'bug,backend',
            since: '2026-05-01T00:00:00.000Z',
            per_page: 100,
            page: 1,
          }),
        })
      );
    });

    it('paginates until a short page is returned', async () => {
      getMock
        .mockResolvedValueOnce({ data: new GitHubIssueBatchBuilder().withCount(100).build() })
        .mockResolvedValueOnce({
          data: new GitHubIssueBatchBuilder().withCount(1).withStartId(101).build(),
        });

      const issues = await client.fetchIssues();

      expect(getMock).toHaveBeenCalledTimes(2);
      expect(issues).toHaveLength(101);
    });

    it('applies the exact creation window client-side', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder()
            .withId(1)
            .withCreatedAt('2026-04-01T00:00:00.000Z')
            .build(),
          new GitHubIssueJsonResponseBuilder()
            .withId(2)
            .withCreatedAt('2026-05-10T00:00:00.000Z')
            .build(),
          new GitHubIssueJsonResponseBuilder()
            .withId(3)
            .withCreatedAt('2026-06-01T00:00:00.000Z')
            .build(),
        ],
      });

      const issues = await client.fetchIssues({
        startDate: '2026-05-01T00:00:00.000Z',
        endDate: '2026-05-31T23:59:59.999Z',
      });

      expect(issues.map((issue) => issue.id)).toEqual(['2']);
    });

    it('filters issues by status client-side', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder().withId(1).withNumber(1).withState('open').build(),
          new GitHubIssueJsonResponseBuilder().withId(2).withNumber(2).withState('closed').build(),
        ],
      });

      const issues = await client.fetchIssues({ status: 'closed' });

      expect(issues).toHaveLength(1);
      expect(issues[0].id).toBe('2');
    });

    it('includes open and closed issues when status is all', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueJsonResponseBuilder().withId(1).withNumber(1).withState('open').build(),
          new GitHubIssueJsonResponseBuilder().withId(2).withNumber(2).withState('closed').build(),
        ],
      });

      const issues = await client.fetchIssues({ status: 'all' });

      expect(issues).toHaveLength(2);
      expect(issues[0].status).toBe('open');
      expect(issues[1].status).toBe('closed');
    });

    it('stops paginating after a full page that passes the end date', async () => {
      getMock.mockResolvedValueOnce({
        data: new GitHubIssueBatchBuilder()
          .withCount(100)
          .withLastCreatedAt('2026-06-01T00:00:00.000Z')
          .build(),
      });

      const issues = await client.fetchIssues({ endDate: '2026-05-31T23:59:59.999Z' });

      expect(getMock).toHaveBeenCalledTimes(1);
      expect(issues).toHaveLength(99);
    });

    it('stops paginating on an empty page', async () => {
      getMock.mockResolvedValueOnce({ data: [] });

      const issues = await client.fetchIssues();

      expect(getMock).toHaveBeenCalledTimes(1);
      expect(issues).toEqual([]);
    });

    it('maps 401 responses to an authentication error', async () => {
      const axiosError = Object.assign(new Error('Unauthorized'), {
        isAxiosError: true,
        response: { status: 401 },
      });
      getMock.mockRejectedValueOnce(axiosError);
      vi.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(client.fetchIssues()).rejects.toThrow(
        'GitHub authentication failed - invalid token'
      );
    });
  });

  describe('fetchComments', () => {
    it('fetches and maps comments for a single issue', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueCommentJsonResponseBuilder()
            .withId(42)
            .withBody('LGTM')
            .withHtmlUrl('https://github.com/owner/repo/issues/10#issuecomment-42')
            .withUpdatedAt('2026-05-03T11:00:00.000Z')
            .withAuthor('alice')
            .build(),
        ],
      });

      const comments = await client.fetchComments({ issueKey: '#10' });

      expect(getMock).toHaveBeenCalledWith(
        '/repos/owner/repo/issues/10/comments',
        expect.objectContaining({ params: { per_page: 100, page: 1 } })
      );
      expect(comments).toEqual([
        {
          id: '42',
          issueKey: '10',
          author: 'alice',
          body: 'LGTM',
          createdAt: '2026-05-03T10:00:00.000Z',
          updatedAt: '2026-05-03T11:00:00.000Z',
          url: 'https://github.com/owner/repo/issues/10#issuecomment-42',
          provider: 'github',
        },
      ]);
    });

    it('fetches repository-wide comments, excludes PR conversation comments and applies the window', async () => {
      getMock.mockResolvedValueOnce({
        data: [
          new GitHubIssueCommentJsonResponseBuilder().withBody('issue comment').build(),
          new GitHubIssueCommentJsonResponseBuilder()
            .withId(2)
            .withBody('pr comment')
            .withHtmlUrl('https://github.com/owner/repo/pull/11#issuecomment-2')
            .withIssueUrl('https://api.github.com/repos/owner/repo/issues/11')
            .build(),
          new GitHubIssueCommentJsonResponseBuilder()
            .withId(3)
            .withBody('outside window')
            .withHtmlUrl('https://github.com/owner/repo/issues/12#issuecomment-3')
            .withIssueUrl('https://api.github.com/repos/owner/repo/issues/12')
            .withCreatedAt('2026-04-01T10:00:00.000Z')
            .build(),
        ],
      });

      const comments = await client.fetchComments({
        startDate: '2026-05-01T00:00:00.000Z',
        endDate: '2026-05-31T23:59:59.999Z',
      });

      expect(getMock).toHaveBeenCalledWith(
        '/repos/owner/repo/issues/comments',
        expect.objectContaining({
          params: expect.objectContaining({
            since: '2026-05-01T00:00:00.000Z',
            per_page: 100,
          }),
        })
      );
      expect(comments.map((comment) => comment.id)).toEqual(['1']);
      expect(comments[0].issueKey).toBe('10');
    });
  });
});
