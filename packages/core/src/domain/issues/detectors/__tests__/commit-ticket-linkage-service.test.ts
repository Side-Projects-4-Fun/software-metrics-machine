import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../../../../test/repositories/in-memory-repository';
import { CommitBuilder, IssueBuilder } from '../../../../test/domain/domain-builders';
import type { Commit, Issue } from '../../../../domain-types';
import { CommitTicketLinkageService } from '../commit-ticket-linkage-service';

describe('CommitTicketLinkageService', () => {
  let commitsRepository: InMemoryRepository<Commit>;
  let issuesRepository: InMemoryRepository<Issue>;

  beforeEach(() => {
    commitsRepository = new InMemoryRepository<Commit>();
    issuesRepository = new InMemoryRepository<Issue>();
  });

  it('links Jira ticket keys from cached commits and issues', async () => {
    await commitsRepository.saveAll([
      new CommitBuilder().withHash('a').withSubject('PROJ-1 add feature').withMessage('').build(),
      new CommitBuilder().withHash('b').withSubject('chore').withMessage('no ticket').build(),
    ]);
    await issuesRepository.saveAll([new IssueBuilder().withKey('PROJ-1').build()]);

    const service = new CommitTicketLinkageService(commitsRepository, issuesRepository, 'jira');
    const report = await service.detectCommitTicketLinkage();

    expect(report.detectorId).toBe('issue-commit-ticket-linkage');
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.summary?.linkedPercent).toBe(50);
    expect(report.matched[0].item.ticketKeys).toEqual(['PROJ-1']);
  });

  it('matches GitHub issues using the hash-prefixed number', async () => {
    await commitsRepository.saveAll([
      new CommitBuilder().withHash('a').withSubject('Fixes #123').withMessage('').build(),
      new CommitBuilder().withHash('b').withSubject('mentions 123').withMessage('').build(),
    ]);
    await issuesRepository.saveAll([new IssueBuilder().withKey('123').build()]);

    const service = new CommitTicketLinkageService(commitsRepository, issuesRepository, 'github');
    const report = await service.detectCommitTicketLinkage();

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item.hash).toBe('a');
    expect(report.matched[0].item.ticketKeys).toEqual(['123']);
  });

  it('matches Jira CSV keys literally', async () => {
    await commitsRepository.saveAll([
      new CommitBuilder().withHash('a').withSubject('KAN-9 done').withMessage('').build(),
    ]);
    await issuesRepository.saveAll([new IssueBuilder().withKey('KAN-9').build()]);

    const service = new CommitTicketLinkageService(commitsRepository, issuesRepository, 'jira-csv');
    const report = await service.detectCommitTicketLinkage();

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item.ticketKeys).toEqual(['KAN-9']);
  });

  it('ignores issues without a key', async () => {
    await commitsRepository.saveAll([
      new CommitBuilder().withHash('a').withSubject('PROJ-1 done').withMessage('').build(),
    ]);
    await issuesRepository.saveAll([
      { ...new IssueBuilder().withId('no-key').build(), key: undefined },
      new IssueBuilder().withKey('PROJ-1').build(),
    ]);

    const service = new CommitTicketLinkageService(commitsRepository, issuesRepository, 'jira');
    const report = await service.detectCommitTicketLinkage();

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item.ticketKeys).toEqual(['PROJ-1']);
  });

  it('returns an empty report when no commits are cached', async () => {
    const service = new CommitTicketLinkageService(commitsRepository, issuesRepository, 'jira');
    const report = await service.detectCommitTicketLinkage();

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
  });
});
