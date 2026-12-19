import { describe, expect, it } from 'vitest';
import { CommitTicketLinkageDetector } from '../commit-ticket-linkage-detector';
import { CommitBuilder } from '../../../../test/domain/domain-builders';

const jiraTickets = [
  { key: 'PROJ-123', tokens: ['PROJ-123'] },
  { key: 'PROJ-456', tokens: ['PROJ-456'] },
];

describe('CommitTicketLinkageDetector', () => {
  it('reports linked and unlinked commits', () => {
    const detector = new CommitTicketLinkageDetector();
    const commits = [
      new CommitBuilder()
        .withHash('aaa111')
        .withAuthor('Alice')
        .withSubject('PROJ-123 add login')
        .withMessage('details')
        .withTimestamp('2026-01-01T00:00:00.000Z')
        .build(),
      new CommitBuilder()
        .withHash('bbb222')
        .withAuthor('Bob')
        .withSubject('Fix cart')
        .withMessage('Refs PROJ-456 and PROJ-123')
        .withTimestamp('2026-01-02T00:00:00.000Z')
        .build(),
      new CommitBuilder()
        .withHash('ccc333')
        .withAuthor('Carol')
        .withSubject('Chore')
        .withMessage('no ticket')
        .withTimestamp('2026-01-03T00:00:00.000Z')
        .build(),
    ];

    const report = detector.detect({ commits, tickets: jiraTickets });

    expect(report.detectorId).toBe('issue-commit-ticket-linkage');
    expect(report.namespace).toBe('issue');
    expect(report.total).toBe(3);
    expect(report.matchedCount).toBe(2);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(66.67);
    expect(report.matched[0].item).toEqual({
      hash: 'aaa111',
      subject: 'PROJ-123 add login',
      author: 'Alice',
      timestamp: '2026-01-01T00:00:00.000Z',
      ticketKeys: ['PROJ-123'],
    });
    expect(report.matched[1].item.ticketKeys).toEqual(['PROJ-123', 'PROJ-456']);
    expect(report.unmatched[0].hash).toBe('ccc333');
    expect(report.matched[0].evidence.description).toBe('aaa111 references PROJ-123');
    expect(report.matched[0].evidence.details).toEqual({
      subject: 'PROJ-123 add login',
      author: 'Alice',
      ticketKeys: ['PROJ-123'],
    });
    expect(report.summary).toEqual({
      totalCommits: 3,
      linkedCommits: 2,
      unlinkedCommits: 1,
      linkedPercent: 66.67,
      ticketLinkCounts: { 'PROJ-123': 2, 'PROJ-456': 1 },
      linkedTickets: ['PROJ-123', 'PROJ-456'],
    });
  });

  it('matches GitHub number references with surrounding punctuation', () => {
    const detector = new CommitTicketLinkageDetector();
    const commits = [
      new CommitBuilder().withHash('h1').withSubject('Fixes #123').withMessage('').build(),
      new CommitBuilder().withHash('h2').withSubject('Related #1234').withMessage('').build(),
      new CommitBuilder().withHash('h3').withSubject('Refs #123.').withMessage('').build(),
      new CommitBuilder()
        .withHash('h4')
        .withSubject('No marker 123')
        .withMessage('nothing')
        .build(),
    ];

    const report = detector.detect({
      commits,
      tickets: [{ key: '123', tokens: ['#123'] }],
    });

    expect(report.matchedCount).toBe(2);
    expect(report.matched[0].item.hash).toBe('h1');
    expect(report.matched[1].item.hash).toBe('h3');
    expect(report.unmatchedCount).toBe(2);
    expect(report.summary).toEqual({
      totalCommits: 4,
      linkedCommits: 2,
      unlinkedCommits: 2,
      linkedPercent: 50,
      ticketLinkCounts: { '123': 2 },
      linkedTickets: ['123'],
    });
  });

  it('uses word boundaries and ignores case for ticket keys', () => {
    const detector = new CommitTicketLinkageDetector();
    const commits = [
      new CommitBuilder().withHash('a').withSubject('XPROJ-123 change').withMessage('').build(),
      new CommitBuilder().withHash('b').withSubject('PROJ-1234 change').withMessage('').build(),
      new CommitBuilder().withHash('c').withSubject('fix proj-123').withMessage('').build(),
      new CommitBuilder().withHash('d').withSubject('(PROJ-123)').withMessage('').build(),
    ];

    const report = detector.detect({
      commits,
      tickets: [{ key: 'PROJ-123', tokens: ['PROJ-123'] }],
    });

    expect(report.matchedCount).toBe(2);
    expect(report.matched[0].item.hash).toBe('c');
    expect(report.matched[1].item.hash).toBe('d');
    expect(report.unmatchedCount).toBe(2);
  });

  it('treats regular expression characters in tokens literally', () => {
    const detector = new CommitTicketLinkageDetector();
    const commits = [
      new CommitBuilder().withHash('a').withSubject('PROJX123 change').withMessage('').build(),
      new CommitBuilder().withHash('b').withSubject('PROJ.123 change').withMessage('').build(),
    ];

    const report = detector.detect({
      commits,
      tickets: [{ key: 'PROJ.123', tokens: ['PROJ.123'] }],
    });

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].item.hash).toBe('b');
  });

  it('serializes Date timestamps to ISO strings', () => {
    const detector = new CommitTicketLinkageDetector();
    const commit = new CommitBuilder()
      .withHash('abc')
      .withSubject('PROJ-1')
      .withMessage('')
      .withTimestamp(new Date('2026-01-02T03:04:05.000Z'))
      .build();

    const report = detector.detect({
      commits: [commit],
      tickets: [{ key: 'PROJ-1', tokens: ['PROJ-1'] }],
    });

    expect(report.matched[0].item.timestamp).toBe('2026-01-02T03:04:05.000Z');
  });

  it('returns NaN percentages for an empty commit set', () => {
    const detector = new CommitTicketLinkageDetector();

    const report = detector.detect({ commits: [], tickets: jiraTickets });

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary?.totalCommits).toBe(0);
    expect(report.summary?.linkedCommits).toBe(0);
    expect(report.summary?.unlinkedCommits).toBe(0);
    expect(report.summary?.linkedPercent).toBeNaN();
    expect(report.summary?.ticketLinkCounts).toEqual({});
    expect(report.summary?.linkedTickets).toEqual([]);
  });

  it('marks every commit as unlinked when there are no tickets', () => {
    const detector = new CommitTicketLinkageDetector();
    const commit = new CommitBuilder().withHash('a').withSubject('PROJ-1').withMessage('').build();

    const report = detector.detect({ commits: [commit], tickets: [] });

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
    expect(report.summary?.linkedPercent).toBe(0);
  });
});
