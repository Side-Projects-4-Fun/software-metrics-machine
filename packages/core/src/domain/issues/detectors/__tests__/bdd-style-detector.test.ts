import { describe, expect, it } from 'vitest';
import { BddStyleDetector } from '../bdd-style-detector';
import { IssueBuilder } from '../../../../test/domain/domain-builders';

describe('BddStyleDetector', () => {
  it('classifies an issue with Given, When and Then as BDD', () => {
    const detector = new BddStyleDetector();
    const issue = new IssueBuilder()
      .withDescription('Given a user\nWhen they log in\nThen they see the dashboard')
      .build();

    const report = detector.detect([issue]);

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(0);
    expect(report.matchPercent).toBe(100);
    expect(report.matched[0].item).toBe(issue);
    expect(report.matched[0].evidence.details).toMatchObject({
      field: 'description',
      clauses: ['Given', 'When', 'Then'],
    });
  });

  it('matches clauses case-insensitively', () => {
    const detector = new BddStyleDetector();
    const issue = new IssueBuilder()
      .withDescription('given a cart when it is empty then checkout is disabled')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(100);
  });

  it('does not match when a clause is missing', () => {
    const detector = new BddStyleDetector();
    const issue = new IssueBuilder().withDescription('Given a user\nWhen they log in').build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
  });

  it('falls back to the title when the description is empty', () => {
    const detector = new BddStyleDetector();
    const issue = new IssueBuilder()
      .withTitle('Given the cart When checkout Then order is created')
      .withDescription('   ')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(1);
    expect(report.matched[0].evidence.details).toMatchObject({ field: 'title' });
  });

  it('prefers the description over the title', () => {
    const detector = new BddStyleDetector();
    const issue = new IssueBuilder()
      .withTitle('Given When Then')
      .withDescription('No Gherkin clauses here')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
  });

  it('computes the BDD share across issues', () => {
    const detector = new BddStyleDetector();
    const bddIssue = new IssueBuilder()
      .withId('1')
      .withDescription('Given a user When they log in Then they see the dashboard')
      .build();
    const plainIssue = new IssueBuilder()
      .withId('2')
      .withDescription('A plain bug report without Gherkin clauses')
      .build();

    const report = detector.detect([bddIssue, plainIssue]);

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.summary).toMatchObject({ bddIssues: 1, nonBddIssues: 1 });
  });

  it('returns an empty report when there are no issues', () => {
    const detector = new BddStyleDetector();

    const report = detector.detect([]);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
  });

  it('uses word boundaries so substrings do not count', () => {
    const detector = new BddStyleDetector();
    const issue = new IssueBuilder().withDescription('misgiven whenever thenot').build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
  });
});
