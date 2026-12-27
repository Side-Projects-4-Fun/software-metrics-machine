import { issueAPI } from '@/server/api/issues';
import { fetchAPI } from '@/server/api/client';
import { IssueMetricsBuilder } from '../../builders/api-response/issue-metrics.builder';
import { IssueDetectionBuilder } from '../../builders/api-response/issue-detection.builder';
import { IssueAuthorProportionBuilder } from '../../builders/api-response/issue-author-proportion.builder';
import { CommitTicketLinkageBuilder } from '../../builders/api-response/commit-ticket-linkage.builder';

jest.mock('@/server/api/client', () => ({
  fetchAPI: jest.fn(),
}));

const mockFetchAPI = fetchAPI as jest.Mock;

describe('issueAPI.metrics', () => {
  it('requests issue metrics with camelCase date params', async () => {
    const response = new IssueMetricsBuilder().build();
    mockFetchAPI.mockResolvedValue(response);

    const result = await issueAPI.metrics({ startDate: '2026-01-01', endDate: '2026-01-31' });

    expect(mockFetchAPI).toHaveBeenCalledWith('/api/metrics/issues', {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    });
    expect(result).toBe(response);
  });
});

describe('issueAPI detectors', () => {
  it('calls the detect endpoint with the bdd-style detector and filters', async () => {
    const report = new IssueDetectionBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    const result = await issueAPI.detectBddStyle({
      start_date: '2026-01-01',
      end_date: '2026-01-31',
      labels: 'bug,payments',
    });

    expect(mockFetchAPI).toHaveBeenCalledWith('/issues/detect', {
      start_date: '2026-01-01',
      end_date: '2026-01-31',
      labels: 'bug,payments',
      detector: 'bdd-style',
    });
    expect(result).toBe(report);
  });

  it('calls the detect endpoint with the author-proportion detector', async () => {
    const report = new IssueAuthorProportionBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    await issueAPI.detectAuthorProportion({
      start_date: '2026-01-01',
      end_date: '2026-01-31',
    });

    expect(mockFetchAPI).toHaveBeenCalledWith('/issues/detect', {
      start_date: '2026-01-01',
      end_date: '2026-01-31',
      detector: 'author-proportion',
    });
  });

  it('calls the detect endpoint with the spike-proportion detector', async () => {
    const report = new IssueDetectionBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    await issueAPI.detectSpikeProportion({ labels: 'spike' });

    expect(mockFetchAPI).toHaveBeenCalledWith('/issues/detect', {
      labels: 'spike',
      detector: 'spike-proportion',
    });
  });

  it('calls the detect endpoint with the bug-ratio detector', async () => {
    const report = new IssueDetectionBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    await issueAPI.detectBugRatio({ start_date: '2026-01-01' });

    expect(mockFetchAPI).toHaveBeenCalledWith('/issues/detect', {
      start_date: '2026-01-01',
      detector: 'bug-ratio',
    });
  });

  it('calls the detect endpoint with the scope-updates detector', async () => {
    const report = new IssueDetectionBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    await issueAPI.detectScopeUpdates({ end_date: '2026-01-31' });

    expect(mockFetchAPI).toHaveBeenCalledWith('/issues/detect', {
      end_date: '2026-01-31',
      detector: 'scope-updates',
    });
  });

  it('calls the detect endpoint with the commit-ticket-linkage detector', async () => {
    const report = new CommitTicketLinkageBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    const result = await issueAPI.detectCommitTicketLinkage();

    expect(mockFetchAPI).toHaveBeenCalledWith('/issues/detect', {
      detector: 'commit-ticket-linkage',
    });
    expect(result).toBe(report);
  });

  it('calls the bdd-style detector without params', async () => {
    const report = new IssueDetectionBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    await issueAPI.detectBddStyle();

    expect(mockFetchAPI).toHaveBeenCalledWith('/issues/detect', { detector: 'bdd-style' });
  });
});
