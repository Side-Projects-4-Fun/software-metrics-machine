import {
  buildPipelineApiParams,
  buildChangeRequestApiParams,
  buildIssueMetricsApiParams,
  buildIssueDetectorApiParams,
} from '@/server/utils/apiParams';

describe('buildChangeRequestApiParams', () => {
  it('includes status when changeRequestStatus is provided', () => {
    const params = buildChangeRequestApiParams({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      authorSelect: ['alice'],
      excludeAuthorSelect: ['bot'],
      excludeCommenterSelect: ['renovate'],
      labelSelector: ['bug'],
      changeRequestStatus: 'merged',
      aggregateBy: 'week',
      timezone: 'Europe/Madrid',
      weekends: 'weekends_only',
      outlierMode: 'flag',
      themeWords: 2,
    });

    expect(params.status).toBe('merged');
    expect(params.start_date).toBe('2026-01-01');
    expect(params.end_date).toBe('2026-01-31');
    expect(params.authors).toBe('alice');
    expect(params.exclude_authors).toBe('bot');
    expect(params.exclude_commenters).toBe('renovate');
    expect(params.labels).toBe('bug');
    expect(params.timezone).toBe('Europe/Madrid');
    expect(params.weekends).toBe('weekends_only');
    expect(params.outlier_mode).toBe('flag');
    expect(params.theme_words).toBe(2);
  });

  it('omits status when changeRequestStatus is not provided', () => {
    const params = buildChangeRequestApiParams({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      authorSelect: [],
      labelSelector: [],
      aggregateBy: 'month',
    });

    expect(params.status).toBeUndefined();
  });
});

describe('buildPipelineApiParams', () => {
  it('includes average cleanup filters', () => {
    const params = buildPipelineApiParams({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      workflowSelector: 'release.yml',
      workflowStatus: ['completed'],
      workflowConclusions: ['success'],
      jobSelector: ['deploy'],
      branch: ['main'],
      event: ['push'],
      aggregateMetric: 'avg',
      weekends: 'weekends_only',
      outlierMode: 'exclude',
    });

    expect(params.weekends).toBe('weekends_only');
    expect(params.outlier_mode).toBe('exclude');
    expect(params.workflow_path).toBe('release.yml');
    expect(params.job_name).toBe('deploy');
  });
});

describe('buildIssueMetricsApiParams', () => {
  it('uses camelCase date params', () => {
    const params = buildIssueMetricsApiParams({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    });

    expect(params.startDate).toBe('2026-01-01');
    expect(params.endDate).toBe('2026-01-31');
  });

  it('omits empty dates', () => {
    const params = buildIssueMetricsApiParams({ startDate: '', endDate: '' });

    expect(params.startDate).toBeUndefined();
    expect(params.endDate).toBeUndefined();
  });
});

describe('buildIssueDetectorApiParams', () => {
  it('uses snake_case dates and joins labels', () => {
    const params = buildIssueDetectorApiParams({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      labelSelector: ['bug', 'payments'],
    });

    expect(params.start_date).toBe('2026-01-01');
    expect(params.end_date).toBe('2026-01-31');
    expect(params.labels).toBe('bug,payments');
  });

  it('omits empty dates and labels', () => {
    const params = buildIssueDetectorApiParams({
      startDate: '',
      endDate: '',
      labelSelector: [],
    });

    expect(params.start_date).toBeUndefined();
    expect(params.end_date).toBeUndefined();
    expect(params.labels).toBeUndefined();
  });
});