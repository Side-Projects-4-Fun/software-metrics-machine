import { describe, expect, it } from 'vitest';
import { IssueBugRatioDetector } from '../issue-bug-ratio-detector';
import { IssueBuilder } from '../../../../test/domain/domain-builders';

describe('IssueBugRatioDetector', () => {
  it('classifies issues whose title contains bug as bugs', () => {
    const detector = new IssueBugRatioDetector();
    const bug = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Fix bug in checkout')
      .build();
    const feature = new IssueBuilder()
      .withId('2')
      .withKey('PROJ-2')
      .withTitle('Add checkout flow')
      .build();

    const report = detector.detect([bug, feature]);

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.matched[0].item).toBe(bug);
    expect(report.matched[0].evidence.description).toContain('title mentions "bug"');
    expect(report.matched[0].evidence.details).toMatchObject({
      title: 'Fix bug in checkout',
      labels: [],
      matchedBy: ['title'],
    });
    expect(report.matched[0].evidence.captures).toEqual({ bug: 'Bug' });
    expect(report.summary).toMatchObject({
      bugTickets: 1,
      nonBugTickets: 1,
      totalTickets: 2,
    });
  });

  it('matches title bugs case-insensitively and in plural form', () => {
    const detector = new IssueBugRatioDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Fix BUGS in cart')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(100);
  });

  it('does not match bug inside another word', () => {
    const detector = new IssueBugRatioDetector();
    const debug = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Debug checkout flow')
      .build();
    const buggy = new IssueBuilder()
      .withId('2')
      .withKey('PROJ-2')
      .withTitle('Fix buggy rendering')
      .build();

    const report = detector.detect([debug, buggy]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(2);
  });

  it('classifies issues with the bug label as bugs', () => {
    const detector = new IssueBugRatioDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Checkout fails')
      .withLabels(['Bug'])
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].evidence.description).toContain('label "bug" is present');
    expect(report.matched[0].evidence.details).toMatchObject({
      title: 'Checkout fails',
      labels: ['Bug'],
      matchedBy: ['label'],
    });
    expect(report.matched[0].evidence.patternId).toBeUndefined();
  });

  it('requires an exact case-insensitive bug label', () => {
    const detector = new IssueBugRatioDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Checkout fails')
      .withLabels(['debug', 'bugfix'])
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
  });

  it('records both title and label matches when both apply', () => {
    const detector = new IssueBugRatioDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Bug: checkout crashes')
      .withLabels([' bug '])
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].evidence.details).toMatchObject({
      matchedBy: ['title', 'label'],
    });
  });

  it('ignores bug mentions in the description', () => {
    const detector = new IssueBugRatioDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Improve checkout')
      .withDescription('Bug report details')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
  });

  it('computes the bug share across tickets', () => {
    const detector = new IssueBugRatioDetector();
    const issues = [
      new IssueBuilder().withId('1').withTitle('Fix bug in checkout').build(),
      new IssueBuilder().withId('2').withTitle('Refine cart logic').withLabels(['bug']).build(),
      new IssueBuilder().withId('3').withTitle('Add search').build(),
      new IssueBuilder().withId('4').withTitle('Update dependencies').build(),
    ];

    const report = detector.detect(issues);

    expect(report.total).toBe(4);
    expect(report.matchedCount).toBe(2);
    expect(report.matchPercent).toBe(50);
    expect(report.summary).toMatchObject({
      bugTickets: 2,
      nonBugTickets: 2,
      totalTickets: 4,
    });
  });

  it('returns an empty report when there are no issues', () => {
    const detector = new IssueBugRatioDetector();

    const report = detector.detect([]);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      bugTickets: 0,
      nonBugTickets: 0,
      totalTickets: 0,
    });
  });
});
