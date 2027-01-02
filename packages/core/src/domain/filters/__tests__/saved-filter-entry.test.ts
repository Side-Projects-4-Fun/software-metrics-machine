import { describe, expect, it } from 'vitest';
import {
  defaultFilters,
  parseDashboardFilters,
  type DashboardFilters,
} from '../saved-filter-entry';

describe('parseDashboardFilters', () => {
  it('returns the fallback filters when no search params are given', () => {
    const parsed = parseDashboardFilters({}, defaultFilters);

    expect(parsed).toEqual(defaultFilters);
  });

  it('parses scalar, array, and comma-separated search params', () => {
    const parsed = parseDashboardFilters(
      {
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        timezone: 'Europe/Madrid',
        workflowSelector: 'ci.yml',
        workflowStatus: 'completed,failure',
        workflowConclusions: ['success'],
        jobSelector: 'build',
        branch: ['main', 'develop'],
        event: 'push,pull_request',
        aggregateMetric: 'sum',
        ignorePatternFiles: 'dist',
        includePatternFiles: 'src',
        authorSelectSourceCode: ['Ada'],
        topEntries: '50',
        typeChurn: 'deleted',
        authorSelect: ['Ada', 'Bob'],
        excludeAuthorSelect: ['Eve'],
        excludeCommenterSelect: ['Mallory'],
        labelSelector: 'bug',
        changeRequestStatus: 'merged',
        aggregateBy: 'day',
        metric: 'coverage',
        category: 'quality',
      },
      defaultFilters
    );

    expect(parsed.startDate).toBe('2026-01-01');
    expect(parsed.endDate).toBe('2026-01-31');
    expect(parsed.timezone).toBe('Europe/Madrid');
    expect(parsed.workflowSelector).toBe('ci.yml');
    expect(parsed.workflowStatus).toEqual(['completed', 'failure']);
    expect(parsed.workflowConclusions).toEqual(['success']);
    expect(parsed.jobSelector).toEqual(['build']);
    expect(parsed.branch).toEqual(['main', 'develop']);
    expect(parsed.event).toEqual(['push', 'pull_request']);
    expect(parsed.aggregateMetric).toBe('sum');
    expect(parsed.ignorePatternFiles).toBe('dist');
    expect(parsed.includePatternFiles).toBe('src');
    expect(parsed.authorSelectSourceCode).toEqual(['Ada']);
    expect(parsed.topEntries).toBe(50);
    expect(parsed.typeChurn).toBe('deleted');
    expect(parsed.authorSelect).toEqual(['Ada', 'Bob']);
    expect(parsed.excludeAuthorSelect).toEqual(['Eve']);
    expect(parsed.excludeCommenterSelect).toEqual(['Mallory']);
    expect(parsed.labelSelector).toEqual(['bug']);
    expect(parsed.changeRequestStatus).toBe('merged');
    expect(parsed.aggregateBy).toBe('day');
    expect(parsed.metric).toBe('coverage');
    expect(parsed.category).toBe('quality');
  });

  it('parses snake_case compare and raw filter aliases', () => {
    const parsed = parseDashboardFilters(
      {
        compare_start_date: '2026-06-01',
        compare_end_date: '2026-06-30',
        raw_filters: 'status=success',
      },
      defaultFilters
    );

    expect(parsed.compareStartDate).toBe('2026-06-01');
    expect(parsed.compareEndDate).toBe('2026-06-30');
    expect(parsed.rawFilters).toBe('status=success');
  });

  it('prefers camelCase compare and raw filters over snake_case aliases', () => {
    const parsed = parseDashboardFilters(
      {
        compareStartDate: '2026-07-01',
        compare_start_date: '2026-06-01',
        compareEndDate: '2026-07-31',
        compare_end_date: '2026-06-30',
        rawFilters: 'status=failure',
        raw_filters: 'status=success',
      },
      defaultFilters
    );

    expect(parsed.compareStartDate).toBe('2026-07-01');
    expect(parsed.compareEndDate).toBe('2026-07-31');
    expect(parsed.rawFilters).toBe('status=failure');
  });

  it('falls back for invalid enum and numeric params', () => {
    const parsed = parseDashboardFilters(
      {
        weekends: 'invalid',
        outlierMode: 'flag',
        period: 'day',
        sonarqubeRemoveFolders: 'false',
        topEntries: 'not-a-number',
      },
      defaultFilters
    );

    expect(parsed.weekends).toBe('include');
    expect(parsed.outlierMode).toBe('flag');
    expect(parsed.period).toBe('day');
    expect(parsed.sonarqubeRemoveFolders).toBe(false);
    expect(parsed.topEntries).toBe(20);
  });

  it('falls back to the fallback top entries when the param is zero', () => {
    const parsed = parseDashboardFilters({ topEntries: '0' }, defaultFilters);

    expect(parsed.topEntries).toBe(20);
  });

  it('parses the true boolean flag and empty array params', () => {
    const parsed = parseDashboardFilters(
      {
        sonarqubeRemoveFolders: 'true',
        branch: [],
        labelSelector: '',
      },
      defaultFilters
    );

    expect(parsed.sonarqubeRemoveFolders).toBe(true);
    expect(parsed.branch).toEqual([]);
    expect(parsed.labelSelector).toEqual([]);
  });

  it('uses custom fallback values when params are absent', () => {
    const fallback: DashboardFilters = {
      ...defaultFilters,
      startDate: '2025-01-01',
      endDate: '2025-01-31',
      timezone: 'UTC',
      workflowSelector: 'ignored.yml',
      aggregateMetric: 'sum',
      ignorePatternFiles: 'a',
      includePatternFiles: 'b',
      topEntries: 5,
      typeChurn: 'deleted',
      changeRequestStatus: 'closed',
      aggregateBy: 'month',
      metric: 'bugs',
      category: 'quality',
      compareStartDate: '2025-02-01',
      compareEndDate: '2025-02-28',
      rawFilters: 'raw',
      period: 'month',
      weekends: 'exclude',
      outlierMode: 'exclude',
      sonarqubeRemoveFolders: false,
    };

    const parsed = parseDashboardFilters({}, fallback);

    expect(parsed.startDate).toBe('2025-01-01');
    expect(parsed.endDate).toBe('2025-01-31');
    expect(parsed.timezone).toBe('UTC');
    expect(parsed.workflowSelector).toBeUndefined();
    expect(parsed.aggregateMetric).toBe('sum');
    expect(parsed.ignorePatternFiles).toBe('a');
    expect(parsed.includePatternFiles).toBe('b');
    expect(parsed.topEntries).toBe(5);
    expect(parsed.typeChurn).toBe('deleted');
    expect(parsed.changeRequestStatus).toBe('closed');
    expect(parsed.aggregateBy).toBe('month');
    expect(parsed.metric).toBe('bugs');
    expect(parsed.category).toBe('quality');
    expect(parsed.compareStartDate).toBe('2025-02-01');
    expect(parsed.compareEndDate).toBe('2025-02-28');
    expect(parsed.rawFilters).toBe('raw');
    expect(parsed.period).toBe('month');
    expect(parsed.weekends).toBe('exclude');
    expect(parsed.outlierMode).toBe('exclude');
    expect(parsed.sonarqubeRemoveFolders).toBe(false);
  });
});
