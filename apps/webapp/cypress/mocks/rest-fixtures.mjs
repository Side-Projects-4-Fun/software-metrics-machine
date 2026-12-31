/**
 * Deterministic REST API payloads for the Cypress happy-path journeys.
 *
 * The webapp renders its data in server components that call the SMM REST API
 * (`SMM_REST_BASE_URL`). Those requests never reach the browser, so the MSW
 * handlers in `handlers.mjs` intercept them inside the Next.js Node process.
 *
 * Keep every fixture shaped like the real REST response — they are typed on the
 * webapp side in `server/api/*.ts`.
 */

/**
 * Reserved host used as `SMM_REST_BASE_URL` during the run. MSW answers every
 * request for it, so nothing is ever resolved over the network.
 */
export const REST_BASE_URL = 'http://smm-rest-stub.local';

/**
 * Minimal `GET /metrics` stub for the journeys. The real catalog lives in
 * `packages/core/src/domain/metrics/`; this only carries the ids the screens
 * under test look up for targets and references.
 */
function metric(id, label, target) {
  return {
    id,
    definition: {
      namespace: id.slice(0, id.indexOf('-')),
      label,
      description: `${label} metric stubbed for the Cypress journeys.`,
      computation: {
        evidence: 'Stubbed for the Cypress journeys.',
        formula: 'Stubbed for the Cypress journeys.',
        notation: id,
      },
      unit: 'count',
      direction: 'neutral',
      shape: 'scalar',
      visibility: 'public',
      status: 'active',
      surfaces: {},
    },
    ...(target ? { target } : {}),
  };
}

const metricCatalog = [
  metric('cr-review-time', 'Review time', { operator: 'lt', value: 24, description: '< 24 hours' }),
  metric('cr-open-time', 'Open time', { operator: 'lt', value: 3, description: '< 3 days' }),
  metric('cr-summary', 'Change request summary', {
    operator: 'custom',
    value: 'High merge rate',
    description: 'High merge rate',
  }),
  metric('cr-first-comment-time', 'First comment time', {
    operator: 'lt',
    value: 4,
    description: '< 4 hours',
  }),
  metric('cr-comments-by-author', 'Comments by author'),
  metric('code-pairing-index', 'Pairing index', { operator: 'gt', value: 30, description: '> 30%' }),
  metric('code-entity-ownership', 'Entity ownership', {
    operator: 'custom',
    value: 'Shared ownership (< 80% single owner)',
    description: 'Shared ownership (< 80% single owner)',
  }),
  metric('code-coupling', 'Coupling', { operator: 'lt', value: 30, description: '< 30% degree' }),
  metric('pl-deployment-frequency', 'Deployment frequency', {
    operator: 'custom',
    value: 'Daily (Elite)',
    description: 'Daily (Elite)',
  }),
  metric('pl-job-status-counts', 'Job status counts', {
    operator: 'gt',
    value: 90,
    description: '> 90%',
  }),
  metric('pl-jobs-summary', 'Jobs summary', {
    operator: 'custom',
    value: '0 reruns',
    description: '0 reruns',
  }),
  metric('pl-job-duration', 'Job duration', { operator: 'lt', value: 5, description: '< 5 min' }),
  metric('pl-run-duration', 'Run duration', { operator: 'lt', value: 10, description: '< 10 min' }),
  metric('sq-complexity', 'Complexity'),
  metric('sq-coverage', 'Coverage'),
  metric('sq-duplication-density', 'Duplication density'),
  metric('sq-measurements', 'Measurements'),
];

export const PROJECT_REPOSITORY = 'acme/widgets';

const dashboardFilters = {
  startDate: '2025-01-01',
  endDate: '2025-03-31',
  timezone: 'UTC',
  workflowStatus: [],
  workflowConclusions: [],
  jobSelector: [],
  branch: [],
  event: [],
  authorSelect: [],
  excludeAuthorSelect: [],
  excludeCommenterSelect: [],
  labelSelector: [],
  weekends: 'include',
  outlierMode: 'include',
  compareStartDate: '2024-10-01',
  compareEndDate: '2024-12-31',
  rawFilters: '',
  period: 'week',
  ignorePatternFiles: '',
  includePatternFiles: '',
  authorSelectSourceCode: [],
  topEntries: 20,
  typeChurn: 'added',
  aggregateMetric: 'avg',
  sonarqubeRemoveFolders: true,
  method: 'average',
};

const savedChangeRequestFilter = {
  id: 'saved-filter-sprint-12-prs',
  name: 'Sprint 12 PRs',
  section: 'change-requests',
  pathname: '/dashboard/change-requests',
  filters: dashboardFilters,
  repository: PROJECT_REPOSITORY,
  createdAt: '2025-03-01T10:00:00.000Z',
};

const sprintReport = {
  id: 'report-sprint-12',
  name: 'Sprint 12 Review',
  repository: PROJECT_REPOSITORY,
  sections: [
    {
      section: 'change-requests',
      savedFilterId: savedChangeRequestFilter.id,
    },
  ],
  createdAt: '2025-03-02T09:00:00.000Z',
};

const quarterWindows = [
  { startDate: '2025-01-06', endDate: '2025-01-12', label: 'Week 1' },
  { startDate: '2025-01-13', endDate: '2025-01-19', label: 'Week 2' },
  { startDate: '2025-01-20', endDate: '2025-01-26', label: 'Week 3' },
  { startDate: '2025-01-27', endDate: '2025-02-02', label: 'Week 4' },
  { startDate: '2025-02-03', endDate: '2025-02-09', label: 'Week 5' },
  { startDate: '2025-02-10', endDate: '2025-02-16', label: 'Week 6' },
  { startDate: '2025-02-17', endDate: '2025-02-23', label: 'Week 7' },
  { startDate: '2025-02-24', endDate: '2025-03-02', label: 'Week 8' },
  { startDate: '2025-03-03', endDate: '2025-03-09', label: 'Week 9' },
  { startDate: '2025-03-10', endDate: '2025-03-16', label: 'Week 10' },
  { startDate: '2025-03-17', endDate: '2025-03-23', label: 'Week 11' },
  { startDate: '2025-03-24', endDate: '2025-03-30', label: 'Week 12' },
];

const multiWindowReport = {
  id: 'report-quarter-windows',
  name: 'Quarterly Windows',
  repository: PROJECT_REPOSITORY,
  sections: [
    {
      section: 'change-requests',
      savedFilterId: savedChangeRequestFilter.id,
    },
  ],
  dateWindows: quarterWindows,
  createdAt: '2025-04-01T09:00:00.000Z',
};

const engineeringHealthEvaluation = {
  generatedAt: '2025-04-01T08:30:00.000Z',
  evaluations: [
    {
      id: 'deployment-frequency',
      category: 'delivery',
      value: {
        value: 3.4,
        value_formatted: '3.40 deployments/day',
        unit: 'deployments/day',
        direction: 'higher_is_better',
        sampleSize: 42,
        series: [
          { period: '2025-02', value: 3, value_formatted: '3.00 deployments/day' },
          { period: '2025-03', value: 3.2, value_formatted: '3.20 deployments/day' },
          { period: '2025-04', value: 3.4, value_formatted: '3.40 deployments/day' },
        ],
      },
      comparison: {
        trend: 'improving',
        delta: 0.4,
        delta_formatted: '+0.40',
        deltaPercentage: 13.3,
        current: 3.4,
        current_formatted: '3.40 deployments/day',
        previous: 3,
        previous_formatted: '3.00 deployments/day',
        summary: 'Deployments per day increased from 3.00 to 3.40.',
      },
      summary: {
        title: 'deployment-frequency',
        valueLabel: 'Deployments per day',
        notes: ['Counted from successful deployment jobs.'],
      },
      target: {
        operator: 'gte',
        value: 2,
        description: 'At least 2 deployments per day',
      },
      recommendation: {
        level: 'good',
        summary: 'Deployment cadence is healthy.',
        actions: ['Keep the current release rhythm.'],
      },
    },
    {
      id: 'coverage',
      category: 'quality',
      value: {
        value: 81.5,
        value_formatted: '81.50%',
        unit: '%',
        direction: 'higher_is_better',
        sampleSize: 320,
      },
      comparison: {
        trend: 'stable',
        delta: 0.5,
        delta_formatted: '+0.50',
        deltaPercentage: 0.6,
        current: 81.5,
        current_formatted: '81.50%',
        previous: 81,
        previous_formatted: '81.00%',
        summary: 'Coverage stayed flat compared with the previous period.',
      },
      summary: {
        title: 'coverage',
        valueLabel: 'Line coverage',
        notes: ['Reported by SonarQube.'],
      },
      target: {
        operator: 'gte',
        value: 80,
        description: 'Line coverage of at least 80%',
      },
      recommendation: {
        level: 'good',
        summary: 'Coverage is above the agreed target.',
        actions: ['Focus new tests on high-churn modules.'],
      },
    },
    {
      id: 'review-time',
      category: 'collaboration',
      value: {
        value: 6.2,
        value_formatted: '6.20 hours',
        unit: 'hours',
        direction: 'lower_is_better',
        sampleSize: 57,
      },
      comparison: {
        trend: 'degrading',
        delta: 1.7,
        delta_formatted: '+1.70',
        deltaPercentage: 37.8,
        current: 6.2,
        current_formatted: '6.20 hours',
        previous: 4.5,
        previous_formatted: '4.50 hours',
        summary: 'Review time increased by 1.70 hours.',
      },
      summary: {
        title: 'review-time',
        valueLabel: 'Average review time',
        notes: ['Measured from first review request to approval.'],
      },
      target: {
        operator: 'lte',
        value: 4,
        description: 'Review time under 4 hours',
      },
      recommendation: {
        level: 'critical',
        summary: 'Review turnaround is above the target.',
        actions: ['Add a second reviewer to the busiest repository area.'],
      },
    },
    {
      id: 'ownership',
      category: 'architecture',
      value: {
        value: 0.62,
        value_formatted: '62.00%',
        unit: '%',
        direction: 'higher_is_better',
        sampleSize: 18,
      },
      comparison: {
        trend: 'unknown',
        delta: null,
        delta_formatted: 'n/a',
        deltaPercentage: null,
        current: 0.62,
        current_formatted: '62.00%',
        previous: null,
        previous_formatted: 'n/a',
        summary: 'No previous period data available for comparison.',
      },
      summary: {
        title: 'ownership',
        valueLabel: 'Knowledge distribution',
        notes: ['Share of components with at least two active contributors.'],
      },
      target: {
        operator: 'gte',
        value: 0.6,
        description: 'At least 60% of components owned by two or more people',
      },
      recommendation: {
        level: 'watch',
        summary: 'Knowledge distribution is close to the target.',
        actions: ['Pair on the single-owner components.'],
      },
    },
  ],
};

export const restResponses = {
  '/metrics': {
    result: metricCatalog,
  },
  '/configuration': {
    result: {
      git_provider: 'github',
      github_repository: PROJECT_REPOSITORY,
      git_repository_location: '/workspace/widgets',
      store_data: true,
      deployment_frequency_targets: [{ pipeline: 'deploy', job: 'release' }],
      main_branch: 'main',
      logging_level: 'INFO',
      jira_url: null,
      jira_email: null,
      jira_token: null,
      jira_project: null,
      jira_story_points_field: 'customfield_10016',
      github_story_points_field: 'Effort',
      sonar_url: null,
      sonar_project: null,
    },
  },
  '/projects': {
    result: [{ github_repository: PROJECT_REPOSITORY }],
  },
  '/version': {
    result: { version: '0.0.0-e2e' },
  },
  '/filters': {
    version: 1,
    filters: [savedChangeRequestFilter],
    reports: [sprintReport, multiWindowReport],
  },
  '/code/pairing-index': {
    pairing_index_percentage: 62.5,
    total_analyzed_commits: 48,
    paired_commits: 30,
    top_pairs: [{ author: 'ana', co_author: 'bruno', paired_commits: 12 }],
  },
  '/code/authors': ['ana', 'bruno', 'carla'],
  '/pipelines/summary': {
    total_runs: 128,
    first_run: { createdAt: '2025-01-06T09:00:00.000Z' },
    last_run: { createdAt: '2025-03-28T17:30:00.000Z' },
    in_progress: 2,
    queued: 1,
  },
  '/pipelines/filter-options': {
    workflows: [{ name: 'CI', path: '.github/workflows/ci.yml' }],
    statuses: ['completed', 'in_progress', 'queued'],
    conclusions: ['success', 'failure', 'cancelled'],
    branches: ['main'],
    events: ['push', 'pull_request'],
    jobs: [{ name: 'build', id: 'build' }],
  },
  '/pipelines/dashboard': {
    summary: { total_runs: 128, in_progress: 2, queued: 1 },
    jobs_by_status: [
      { Status: 'completed', Count: 125 },
      { Status: 'in_progress', Count: 2 },
      { Status: 'queued', Count: 1 },
    ],
    runs_duration: [
      {
        workflow: 'CI',
        value: 8.5,
        value_formatted: '8.50 minutes',
        method: 'average',
        min_duration: 4.2,
        min_duration_formatted: '4.20 minutes',
        max_duration: 15.4,
        max_duration_formatted: '15.40 minutes',
        total_runs: 128,
      },
    ],
    runs_by: [
      { period: '2025-03-03', workflow: 'CI', runs: 11 },
      { period: '2025-03-10', workflow: 'CI', runs: 10 },
      { period: '2025-03-17', workflow: 'CI', runs: 12 },
      { period: '2025-03-24', workflow: 'CI', runs: 10 },
      { period: '2025-03-31', workflow: 'CI', runs: 11 },
      { period: '2025-04-07', workflow: 'CI', runs: 9 },
      { period: '2025-04-14', workflow: 'CI', runs: 12 },
      { period: '2025-04-21', workflow: 'CI', runs: 10 },
      { period: '2025-04-28', workflow: 'CI', runs: 11 },
      { period: '2025-05-05', workflow: 'CI', runs: 10 },
      { period: '2025-05-12', workflow: 'CI', runs: 12 },
      { period: '2025-05-19', workflow: 'CI', runs: 10 },
    ],
    jobs_time: [
      {
        job_name: 'build',
        workflow_name: 'CI',
        value: 4.5,
        value_formatted: '4.50 minutes',
        method: 'average',
        count: 120,
      },
    ],
    jobs_time_by_day: [
      {
        day: '2025-03-03',
        value: 4.2,
        value_formatted: '4.20 minutes',
        method: 'average',
        count: 6,
      },
    ],
    jobs_duration_by_workflow: [
      { workflow: 'CI', jobs: { build: 4.5 }, jobs_formatted: { build: '4.50 minutes' } },
    ],
    jobs_summary: [
      {
        workflow_name: 'CI',
        job_name: 'build',
        total_runs: 120,
        value: 4.5,
        value_formatted: '4.50 minutes',
        method: 'average',
        success_count: 112,
        failure_count: 8,
        success_rate: 93.3,
        failure_rate: 6.7,
        rerun_count: 5,
      },
    ],
    jobs_reruns_by_day: [{ day: '2025-03-04', rerun_count: 2 }],
    job_steps_time: [
      {
        name: 'checkout',
        value: 0.5,
        value_formatted: '30.00 seconds',
        method: 'average',
        count: 120,
      },
    ],
    job_steps_time_total_minutes: 60,
    job_steps_time_total_minutes_formatted: '60.00 minutes',
    job_steps_time_by_day: [
      {
        day: '2025-03-03',
        steps: [
          {
            name: 'checkout',
            value: 0.5,
            value_formatted: '30.00 seconds',
            method: 'average',
          },
        ],
      },
    ],
  },
  '/pipelines/evaluate': {
    generatedAt: '2025-04-01T08:30:00.000Z',
    signals: [
      {
        id: 'slow-pipeline-runs',
        title: 'Slow pipeline runs',
        description: 'Average run duration is above the agreed target for the selected window.',
        severity: 'warning',
        category: 'duration',
        metrics: [
          { label: 'Average duration', value: '8.50 minutes' },
          { label: 'Target', value: '8.00 minutes' },
        ],
      },
    ],
    summary: {
      totalRuns: 128,
      durationMinutes: 8.5,
      durationMinutes_formatted: '8.50 minutes',
      method: 'average',
      successRate: 93.3,
      failureRate: 6.7,
      totalReruns: 5,
      bottleneckJob: 'build',
      bottleneckJobSharePercent: 52.9,
      slowestWorkflow: 'CI',
    },
  },
  '/pipelines/jobs-summary': [
    {
      workflow_name: 'CI',
      job_name: 'build',
      total_runs: 120,
      value: 4.5,
      value_formatted: '4.50 minutes',
      method: 'average',
      success_count: 112,
      failure_count: 8,
      success_rate: 93.3,
      failure_rate: 6.7,
      rerun_count: 5,
    },
  ],
  '/dora/deployment-frequency': [
    {
      pipeline: 'deploy',
      job: 'release',
      days: '2025-03-03',
      weeks: '2025-W10',
      months: '2025-03',
      daily_counts: 3,
      weekly_counts: 11,
      monthly_counts: 42,
      commits: 'abc123',
      links: '',
    },
  ],
  '/change-requests/summary': {
    total: 96,
    merged: 74,
    closed: 14,
    open: 8,
    first_change_request: { created_at: '2025-01-07T10:15:00.000Z' },
    last_change_request: { created_at: '2025-03-27T16:45:00.000Z' },
    top_themes: [],
    labels: [],
  },
  '/change-requests/filter-options': {
    authors: ['ana', 'bruno'],
    commenters: ['carla'],
    labels: ['bug', 'feature'],
  },
  '/change-requests/review-time': [
    { author: 'ana', value: 3.2, value_formatted: '3.20 hours', method: 'average' },
  ],
  '/change-requests/evaluate': {
    generatedAt: '2025-04-01T08:30:00.000Z',
    signals: [
      {
        id: 'slow-review-turnaround',
        title: 'Slow review turnaround',
        description: 'Review time is above the agreed target for the selected window.',
        severity: 'warning',
        category: 'collaboration',
        metrics: [
          { label: 'Review time', value: '5.50 hours' },
          { label: 'Target', value: '4.00 hours' },
        ],
      },
    ],
    summary: {
      totalChangeRequests: 96,
      mergedChangeRequests: 74,
      openChangeRequests: 8,
      commentsPerChangeRequest: 3.4,
      reviewHours: 5.5,
      reviewHours_formatted: '5.50 hours',
      openDays: 2.2,
      openDays_formatted: '2.20 days',
      method: 'average',
      uniqueAuthors: 7,
      topReviewer: 'ana',
      bottleneckAuthor: 'bruno',
    },
  },
  '/engineering-health/evaluate': engineeringHealthEvaluation,
};

/**
 * `GET /pipelines/detect` returns a different report per `detector` query
 * parameter, so these payloads are keyed by detector id instead of by pathname.
 */
export const pipelineDetectorResponses = {
  'flaky-tests': {
    detectorId: 'flaky-tests',
    namespace: 'pipeline',
    total: 3,
    matchedCount: 0,
    unmatchedCount: 3,
    matchRate: 0,
    matchPercent: 0,
    matched: [],
    unmatched: [],
    summary: { flakySteps: 0, rerunFlakySteps: 0, stableSteps: 3, minRuns: 5 },
  },
  'test-failure-rate': {
    detectorId: 'test-failure-rate',
    namespace: 'pipeline',
    total: 3,
    matchedCount: 0,
    unmatchedCount: 3,
    matchRate: 0,
    matchPercent: 0,
    matched: [],
    unmatched: [],
    summary: {
      overallFailureRate: 0.02,
      totalRuns: 128,
      totalFailures: 3,
      failingSteps: 0,
      passingSteps: 3,
      minRuns: 5,
      minFailureRate: 0.1,
    },
  },
  'test-suite-duration': {
    detectorId: 'test-suite-duration',
    namespace: 'pipeline',
    total: 3,
    matchedCount: 0,
    unmatchedCount: 3,
    matchRate: 0,
    matchPercent: 0,
    matched: [],
    unmatched: [],
    summary: { measuredSuites: 0, missingSuites: 3, totalSuites: 3, totalRuns: 128 },
  },
  'test-suite-continuity': {
    detectorId: 'test-suite-continuity',
    namespace: 'pipeline',
    total: 3,
    matchedCount: 0,
    unmatchedCount: 3,
    matchRate: 0,
    matchPercent: 0,
    matched: [],
    unmatched: [],
    summary: {
      totalTargets: 3,
      continuousTargets: 0,
      nonContinuousTargets: 3,
      targetsWithoutRuns: 3,
      totalWorkflowRuns: 128,
      minCoverage: 0.9,
    },
  },
};
