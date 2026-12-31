import { describe, expect, it } from 'vitest';
import { ChangeRequestsRepository } from '../../../domain';
import {
  PullRequestJsonResponseBuilder,
  PullRequestCommentJsonResponseBuilder,
} from '../../../test/github/github-builders';
import { TimeZoneProvider } from '../../../infrastructure/timezone-provider';
import { RepositoryBuilder } from '../../../test/repositories/repository-builders';
import type {
  PullRequestCommentJsonResponse,
  PullRequestJsonResponse,
} from '../../../providers/github/github-response-types';

const timeZoneProvider = new TimeZoneProvider('UTC');

describe('ChangeRequestsRepository filters', () => {
  it('excludes change request authors from loaded results', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withAuthor('alice')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withAuthor('bot')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      excludeAuthors: ['bot'],
    });

    expect(changeRequests.map((changeRequest) => changeRequest.author.login)).toEqual(['alice']);
  });

  it('excludes commenters from change request comments without removing the change request', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([new PullRequestJsonResponseBuilder().withId('1').withAuthor('alice').build()])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>()
        .withLoadAll([
          new PullRequestCommentJsonResponseBuilder()
            .withId(1)
            .withReviewId(1)
            .withAuthor('reviewer')
            .withPullRequestUrl('https://api.github.com/repos/acme/app/pulls/1')
            .build(),
          new PullRequestCommentJsonResponseBuilder()
            .withId(2)
            .withReviewId(2)
            .withAuthor('bot')
            .withPullRequestUrl('https://api.github.com/repos/acme/app/pulls/1')
            .build(),
        ])
        .build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      excludeCommenters: ['bot'],
    });

    expect(changeRequests).toHaveLength(1);
    expect(changeRequests[0].totalComments).toBe(1);
    expect(changeRequests[0].comments.map((comment) => comment.author.login)).toEqual(['reviewer']);
  });

  it('applies raw filters as a final generic filter over loaded change requests', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withAuthor('alice')
            .withTitle('Keep this change request')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withAuthor('bob')
            .withTitle('Ignore this change request')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      rawFilters: 'author.login=alice,bob|title=Keep this change request',
    });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('excludes change requests created before the startDate', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withCreatedAt('2026-01-01T00:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withCreatedAt('2026-02-01T00:00:00Z')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      startDate: '2026-01-15',
    });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([2]);
  });

  it('excludes change requests created after the endDate', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withCreatedAt('2026-01-01T00:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withCreatedAt('2026-02-01T00:00:00Z')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      endDate: '2026-01-15',
    });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('includes change requests created within both the startDate and endDate bounds', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withCreatedAt('2026-01-01T00:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withCreatedAt('2026-01-15T00:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('3')
            .withNumber('3')
            .withCreatedAt('2026-02-01T00:00:00Z')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      startDate: '2026-01-10',
      endDate: '2026-01-20',
    });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([2]);
  });

  it('excludes weekend change requests when cleaning.weekends is set to exclude', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withCreatedAt('2026-06-06T10:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withCreatedAt('2026-06-08T10:00:00Z')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      cleaning: { weekends: 'exclude' },
    });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([2]);
  });

  it('keeps only weekend change requests when cleaning.weekends is set to weekends_only', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withCreatedAt('2026-06-06T10:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withCreatedAt('2026-06-08T10:00:00Z')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({
      cleaning: { weekends: 'weekends_only' },
    });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('keeps only change requests whose author matches the authors filter, case-insensitively', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withAuthor('Alice')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withAuthor('bob')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({ authors: ['alice'] });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('keeps only change requests with a label matching the labels filter, case-insensitively, excluding label-less ones', async () => {
    const labelFixture = {
      id: 'l1',
      node_id: '',
      url: '',
      color: '',
      default: false,
      description: '',
    };

    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withLabels([{ ...labelFixture, name: 'Bug' }])
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withLabels([{ ...labelFixture, name: 'enhancement' }])
            .build(),
          new PullRequestJsonResponseBuilder().withId('3').withNumber('3').withLabels([]).build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({ labels: ['bug'] });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('keeps only merged change requests when filters.state is "merged"', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withMergedAt('2026-01-02T00:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder().withId('2').withNumber('2').build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({ state: 'merged' });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('excludes a change request that is both merged and closed when filters.state is "closed"', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder()
            .withId('1')
            .withNumber('1')
            .withClosedAt('2026-01-02T00:00:00Z')
            .build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withClosedAt('2026-01-03T00:00:00Z')
            .withMergedAt('2026-01-03T00:00:00Z')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({ state: 'closed' });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('keeps only change requests with neither closedAt nor mergedAt when filters.state is "open"', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder().withId('1').withNumber('1').build(),
          new PullRequestJsonResponseBuilder()
            .withId('2')
            .withNumber('2')
            .withClosedAt('2026-01-03T00:00:00Z')
            .build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({ state: 'open' });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('keeps only change requests with a truthy draft field when filters.state is "draft"', async () => {
    const draftChangeRequest = Object.assign(
      new PullRequestJsonResponseBuilder().withId('1').withNumber('1').build(),
      { draft: true }
    );
    const regularChangeRequest = new PullRequestJsonResponseBuilder()
      .withId('2')
      .withNumber('2')
      .build();

    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([draftChangeRequest, regularChangeRequest])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters({ state: 'draft' });

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1]);
  });

  it('returns all cached change requests mapped, unfiltered, when no filters argument is passed', async () => {
    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([
          new PullRequestJsonResponseBuilder().withId('1').withNumber('1').build(),
          new PullRequestJsonResponseBuilder().withId('2').withNumber('2').build(),
        ])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters();

    expect(changeRequests.map((changeRequest) => changeRequest.number)).toEqual([1, 2]);
  });

  it('falls back to defaults when body, merged_at, closed_at, user, labels and html_url are missing', async () => {
    const changeRequestWithoutOptionalFields = new PullRequestJsonResponseBuilder()
      .withId('1')
      .withNumber('1')
      .build();
    Reflect.deleteProperty(changeRequestWithoutOptionalFields, 'body');
    Reflect.deleteProperty(changeRequestWithoutOptionalFields, 'merged_at');
    Reflect.deleteProperty(changeRequestWithoutOptionalFields, 'closed_at');
    Reflect.deleteProperty(changeRequestWithoutOptionalFields, 'user');
    Reflect.deleteProperty(changeRequestWithoutOptionalFields, 'labels');
    Reflect.deleteProperty(changeRequestWithoutOptionalFields, 'html_url');

    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>()
        .withLoadAll([changeRequestWithoutOptionalFields])
        .build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters();

    expect(changeRequests).toHaveLength(1);
    expect(changeRequests[0].description).toBe('');
    expect(changeRequests[0].mergedAt).toBeUndefined();
    expect(changeRequests[0].closedAt).toBeUndefined();
    expect(changeRequests[0].author).toEqual({ login: 'unknown', id: 0 });
    expect(changeRequests[0].labels).toEqual([]);
    expect(changeRequests[0].url).toBe('');
  });

  it('maps the review comment file path from the provider payload', async () => {
    const changeRequest = new PullRequestJsonResponseBuilder().withId('1').withNumber('1').build();

    const comment = new PullRequestCommentJsonResponseBuilder()
      .withId(1)
      .withPath('src/cart.test.ts')
      .withPullRequestUrl(`https://api.github.com/repos/acme/app/pulls/${changeRequest.number}`)
      .build();

    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>().withLoadAll([changeRequest]).build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([comment]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters();

    expect(changeRequests[0].comments[0].path).toBe('src/cart.test.ts');
  });

  it('falls back to defaults when a comment has no pull_request_review_id, user or reactions', async () => {
    const changeRequest = new PullRequestJsonResponseBuilder().withId('1').withNumber('1').build();

    const comment = new PullRequestCommentJsonResponseBuilder()
      .withId(1)
      .withPullRequestUrl(`https://api.github.com/repos/acme/app/pulls/${changeRequest.number}`)
      .build();
    const commentWithoutOptionalFields = { ...comment };
    Reflect.deleteProperty(commentWithoutOptionalFields, 'pull_request_review_id');
    Reflect.deleteProperty(commentWithoutOptionalFields, 'user');
    Reflect.deleteProperty(commentWithoutOptionalFields, 'reactions');

    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>().withLoadAll([changeRequest]).build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>()
        .withLoadAll([commentWithoutOptionalFields])
        .build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters();

    expect(changeRequests).toHaveLength(1);
    const [mappedComment] = changeRequests[0].comments;
    expect(mappedComment.change_request_review_id).toBe(0);
    expect(mappedComment.author).toEqual({ login: 'unknown', id: 0 });
    expect(mappedComment.reactions).toEqual({
      url: '',
      total_count: 0,
      '+1': 0,
      '-1': 0,
      laugh: 0,
      hooray: 0,
      confused: 0,
      heart: 0,
      rocket: 0,
      eyes: 0,
    });
  });

  it('maps comment author, review id and reaction counts from the provider payload', async () => {
    const changeRequest = new PullRequestJsonResponseBuilder().withId('1').withNumber('1').build();

    const comment = new PullRequestCommentJsonResponseBuilder()
      .withId(7)
      .withBody('Nice work')
      .withAuthor('reviewer', 9)
      .withReviewId(3)
      .withPullRequestUrl(`https://api.github.com/repos/acme/app/pulls/${changeRequest.number}`)
      .withReactions({
        url: 'https://api.github.com/reactions',
        total_count: 12,
        '+1': 5,
        '-1': 1,
        laugh: 2,
        hooray: 1,
        confused: 0,
        heart: 2,
        rocket: 1,
        eyes: 0,
      })
      .build();

    const repository = new ChangeRequestsRepository(
      new RepositoryBuilder<PullRequestJsonResponse>().withLoadAll([changeRequest]).build(),
      new RepositoryBuilder<PullRequestCommentJsonResponse>().withLoadAll([comment]).build(),
      timeZoneProvider
    );

    const changeRequests = await repository.loadChangeRequestsWithFilters();

    expect(changeRequests[0].comments[0]).toMatchObject({
      id: 7,
      body: 'Nice work',
      change_request_review_id: 3,
      author: { login: 'reviewer', id: 9 },
      reactions: {
        url: 'https://api.github.com/reactions',
        total_count: 12,
        '+1': 5,
        '-1': 1,
        laugh: 2,
        hooray: 1,
        confused: 0,
        heart: 2,
        rocket: 1,
        eyes: 0,
      },
    });
  });
});
