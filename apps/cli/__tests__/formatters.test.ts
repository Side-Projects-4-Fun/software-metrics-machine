import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatCompleteReport } from '../src/formatters';

const report = {
  timestamp: '2026-01-15T10:00:00.000Z',
  filters: {
    startDate: '2026-01-01',
    endDate: '2026-01-31',
    empty: '',
  },
  changeRequests: {
    totalChangeRequests: 12,
    leadTime: { average: 2.5, unit: 'days' },
  },
  deployment: {
    pipelineMetrics: { totalRuns: 20, successRate: 0.9 },
  },
  code: {
    pairingIndex: { pairingIndexPercentage: 42.5 },
  },
  issues: {
    totalIssues: 7,
  },
  quality: {
    coverage: 81.5,
    bugs: 2,
    filters: { ignored: true },
  },
};

describe('formatCompleteReport', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns pretty-printed JSON for the json format', () => {
    const output = formatCompleteReport(report, { format: 'json' });

    expect(output).toBe(JSON.stringify(report, null, 2));
  });

  it('returns section rows for the csv format and skips quality filters', () => {
    const output = formatCompleteReport(report, { format: 'csv' });

    expect(output).toContain('section,metric,value');
    expect(output).toContain('Change request,total_prs,12');
    expect(output).toContain('Change request,lead_time,2.5');
    expect(output).toContain('Deployment,total_runs,20');
    expect(output).toContain('Deployment,success_rate,90.0');
    expect(output).toContain('Code,pairing_index,42.5');
    expect(output).toContain('Issues,total_issues,7');
    expect(output).toContain('Quality,coverage,81.5');
    expect(output).toContain('Quality,bugs,2');
    expect(output).not.toContain('Quality,filters');
  });

  it('returns only the sections present in a sparse csv report', () => {
    const output = formatCompleteReport({ issues: { totalIssues: 3 } }, { format: 'csv' });

    expect(output).toContain('section,metric,value');
    expect(output).toContain('Issues,total_issues,3');
    expect(output).not.toContain('Change request');
    expect(output).not.toContain('Deployment');
    expect(output).not.toContain('Quality');
  });

  it('renders every present section and active filter in the text format', () => {
    const output = formatCompleteReport(report, { format: 'text' });

    expect(output).toContain('Software Metrics Machine');
    expect(output).toContain('Comprehensive Report');
    expect(output).toContain('Generated: 2026-01-15T10:00:00.000Z');
    expect(output).toContain('Applied Filters:');
    expect(output).toContain('  • startDate: 2026-01-01');
    expect(output).toContain('  • endDate: 2026-01-31');
    expect(output).not.toContain('empty:');
    expect(output).toContain('Change Request Metrics');
    expect(output).toContain('Total change requests: 12');
    expect(output).toContain('Deployment Metrics');
    expect(output).toContain('Total Runs: 20');
    expect(output).toContain('Success Rate: 90.0%');
    expect(output).toContain('Code Metrics');
    expect(output).toContain('Pairing Index: 42.5%');
    expect(output).toContain('Issue Metrics');
    expect(output).toContain('Total Issues: 7');
    expect(output).toContain('Quality Metrics');
    expect(output).toContain('Coverage: 81.5');
    expect(output).not.toContain('Quality:filters');
  });

  it('renders a minimal text report with a generated timestamp and no optional sections', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T10:00:00.000Z'));

    const output = formatCompleteReport({}, { format: 'text' });

    expect(output).toContain('Software Metrics Machine');
    expect(output).toContain('Generated: 2026-01-15T10:00:00.000Z');
    expect(output).not.toContain('Applied Filters:');
    expect(output).not.toContain('Change Request Metrics');
    expect(output).not.toContain('Deployment Metrics');
    expect(output).not.toContain('Code Metrics');
    expect(output).not.toContain('Issue Metrics');
    expect(output).not.toContain('Quality Metrics');
  });
});
