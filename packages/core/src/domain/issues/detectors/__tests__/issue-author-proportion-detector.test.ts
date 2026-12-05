import { describe, expect, it } from 'vitest';
import { IssueAuthorProportionDetector } from '../issue-author-proportion-detector';
import { IssueBuilder } from '../../../../test/domain/domain-builders';

describe('IssueAuthorProportionDetector', () => {
  it('computes the proportion of tickets per author', () => {
    const detector = new IssueAuthorProportionDetector();
    const issues = [
      new IssueBuilder().withId('1').withAuthor('Alice').build(),
      new IssueBuilder().withId('2').withAuthor('Alice').build(),
      new IssueBuilder().withId('3').withAuthor('Bob').build(),
      new IssueBuilder().withId('4').withAuthor(undefined).build(),
    ];

    const report = detector.detect(issues);

    expect(report.total).toBe(3);
    expect(report.matchedCount).toBe(3);
    expect(report.unmatchedCount).toBe(0);
    expect(report.matchPercent).toBe(100);
    expect(report.matched.map((match) => match.item)).toEqual([
      { author: 'Alice', tickets: 2, proportion: 0.5, proportionPercent: 50 },
      { author: 'Bob', tickets: 1, proportion: 0.25, proportionPercent: 25 },
      { author: 'Unknown', tickets: 1, proportion: 0.25, proportionPercent: 25 },
    ]);
    expect(report.summary).toMatchObject({
      authors: 3,
      totalTickets: 4,
      unknownAuthorTickets: 1,
      topAuthor: 'Alice',
      topAuthorPercent: 50,
    });
  });

  it('trims author names and groups case-sensitive matches', () => {
    const detector = new IssueAuthorProportionDetector();
    const issues = [
      new IssueBuilder().withId('1').withAuthor(' Alice ').build(),
      new IssueBuilder().withId('2').withAuthor('Alice').build(),
    ];

    const report = detector.detect(issues);

    expect(report.matched[0].item).toMatchObject({ author: 'Alice', tickets: 2 });
  });

  it('describes each author proportion as evidence', () => {
    const detector = new IssueAuthorProportionDetector();
    const issue = new IssueBuilder().withAuthor('Alice').build();

    const report = detector.detect([issue]);

    expect(report.matched[0].evidence.description).toBe('Alice created 1 of 1 tickets (100.00%)');
    expect(report.matched[0].evidence.details).toMatchObject({
      tickets: 1,
      proportion: 1,
      proportionPercent: 100,
    });
  });

  it('returns an empty report when there are no issues', () => {
    const detector = new IssueAuthorProportionDetector();

    const report = detector.detect([]);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      authors: 0,
      totalTickets: 0,
      unknownAuthorTickets: 0,
    });
  });
});
