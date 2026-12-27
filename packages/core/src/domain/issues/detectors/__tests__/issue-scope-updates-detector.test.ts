import { describe, expect, it } from 'vitest';
import { IssueScopeUpdatesDetector } from '../issue-scope-updates-detector';
import { IssueBuilder } from '../../../../test/domain/domain-builders';

describe('IssueScopeUpdatesDetector', () => {
  it('classifies issues updated after creation as updated tickets', () => {
    const detector = new IssueScopeUpdatesDetector();
    const updatedIssue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Add checkout validation')
      .withUrl('https://tracker.example/PROJ-1')
      .withCreatedAt('2026-01-01T00:00:00.000Z')
      .withUpdatedAt('2026-01-15T00:00:00.000Z')
      .build();
    const untouchedIssue = new IssueBuilder()
      .withId('2')
      .withKey('PROJ-2')
      .withTitle('Document setup')
      .withCreatedAt('2026-01-01T00:00:00.000Z')
      .withUpdatedAt('2026-01-01T00:00:00.000Z')
      .build();

    const report = detector.detect([updatedIssue, untouchedIssue]);

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.matched[0].item).toBe(updatedIssue);
    expect(report.matched[0].evidence.description).toBe('Issue PROJ-1 was updated after creation.');
    expect(report.matched[0].evidence.details).toEqual({
      key: 'PROJ-1',
      title: 'Add checkout validation',
      url: 'https://tracker.example/PROJ-1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-15T00:00:00.000Z',
      daysAfterCreation: 14,
    });
    expect(report.summary).toEqual({
      totalTickets: 2,
      ticketsUpdatedAfterCreation: 1,
      ticketsNotUpdatedAfterCreation: 1,
      unknownUpdateStatusTickets: 0,
    });
  });

  it('does not classify an issue with updatedAt equal to createdAt as updated', () => {
    const detector = new IssueScopeUpdatesDetector();
    const issue = new IssueBuilder()
      .withCreatedAt('2026-01-01T00:00:00.000Z')
      .withUpdatedAt('2026-01-01T00:00:00.000Z')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(0);
  });

  it('does not classify an issue with updatedAt earlier than createdAt as updated', () => {
    const detector = new IssueScopeUpdatesDetector();
    const issue = new IssueBuilder()
      .withCreatedAt('2026-01-02T00:00:00.000Z')
      .withUpdatedAt('2026-01-01T00:00:00.000Z')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
    expect(report.summary).toMatchObject({
      ticketsUpdatedAfterCreation: 0,
      ticketsNotUpdatedAfterCreation: 1,
      unknownUpdateStatusTickets: 0,
    });
  });

  it('counts issues without updatedAt as an unknown status', () => {
    const detector = new IssueScopeUpdatesDetector();
    const issue = new IssueBuilder()
      .withCreatedAt('2026-01-01T00:00:00.000Z')
      .withUpdatedAt(undefined)
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
    expect(report.summary).toMatchObject({
      ticketsUpdatedAfterCreation: 0,
      ticketsNotUpdatedAfterCreation: 0,
      unknownUpdateStatusTickets: 1,
    });
  });

  it('counts issues with invalid timestamps as an unknown status', () => {
    const detector = new IssueScopeUpdatesDetector();
    const invalidCreated = new IssueBuilder()
      .withId('1')
      .withCreatedAt('not-a-date')
      .withUpdatedAt('2026-01-15T00:00:00.000Z')
      .build();
    const invalidUpdated = new IssueBuilder()
      .withId('2')
      .withCreatedAt('2026-01-01T00:00:00.000Z')
      .withUpdatedAt('not-a-date')
      .build();

    const report = detector.detect([invalidCreated, invalidUpdated]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(2);
    expect(report.summary).toMatchObject({
      ticketsUpdatedAfterCreation: 0,
      ticketsNotUpdatedAfterCreation: 0,
      unknownUpdateStatusTickets: 2,
    });
  });

  it('rounds elapsed days after creation to two decimals', () => {
    const detector = new IssueScopeUpdatesDetector();
    const issue = new IssueBuilder()
      .withCreatedAt('2026-01-01T00:00:00.000Z')
      .withUpdatedAt('2026-01-02T12:20:00.000Z')
      .build();

    const report = detector.detect([issue]);

    expect(report.matched[0].evidence.details).toMatchObject({
      daysAfterCreation: 1.51,
    });
  });

  it('computes the updated share across tickets and unknown statuses', () => {
    const detector = new IssueScopeUpdatesDetector();
    const issues = [
      new IssueBuilder()
        .withId('1')
        .withCreatedAt('2026-01-01T00:00:00.000Z')
        .withUpdatedAt('2026-01-05T00:00:00.000Z')
        .build(),
      new IssueBuilder()
        .withId('2')
        .withCreatedAt('2026-01-01T00:00:00.000Z')
        .withUpdatedAt('2026-01-01T00:00:00.000Z')
        .build(),
      new IssueBuilder()
        .withId('3')
        .withCreatedAt('2026-01-01T00:00:00.000Z')
        .withUpdatedAt('2026-01-03T00:00:00.000Z')
        .build(),
      new IssueBuilder().withId('4').withCreatedAt('2026-01-01T00:00:00.000Z').build(),
    ];

    const report = detector.detect(issues);

    expect(report.total).toBe(4);
    expect(report.matchedCount).toBe(2);
    expect(report.unmatchedCount).toBe(2);
    expect(report.matchPercent).toBe(50);
    expect(report.summary).toEqual({
      totalTickets: 4,
      ticketsUpdatedAfterCreation: 2,
      ticketsNotUpdatedAfterCreation: 1,
      unknownUpdateStatusTickets: 1,
    });
  });

  it('returns an empty report when there are no issues', () => {
    const detector = new IssueScopeUpdatesDetector();

    const report = detector.detect([]);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toEqual({
      totalTickets: 0,
      ticketsUpdatedAfterCreation: 0,
      ticketsNotUpdatedAfterCreation: 0,
      unknownUpdateStatusTickets: 0,
    });
  });
});
