import { screen } from '@testing-library/react';
import IssuesPage from '@/app/dashboard/issues/page';
import { issueAPI } from '@/server/api';
import { IssueMetricsBuilder } from '../builders/api-response/issue-metrics.builder';
import { IssueDetectionBuilder } from '../builders/api-response/issue-detection.builder';
import { IssueAuthorProportionBuilder } from '../builders/api-response/issue-author-proportion.builder';
import { CommitTicketLinkageBuilder } from '../builders/api-response/commit-ticket-linkage.builder';
import { renderWithProviders } from '../utils/test-providers';
import { suppressConsoleError } from '../utils/suppress-console';

jest.mock('@/server/api', () => ({
  issueAPI: {
    metrics: jest.fn(),
    detectBddStyle: jest.fn(),
    detectAuthorProportion: jest.fn(),
    detectSpikeProportion: jest.fn(),
    detectBugRatio: jest.fn(),
    detectScopeUpdates: jest.fn(),
    detectCommitTicketLinkage: jest.fn(),
  },
}));

const mockIssueAPI = issueAPI as jest.Mocked<typeof issueAPI>;

function setupMockApiResponse() {
  mockIssueAPI.metrics.mockResolvedValue(new IssueMetricsBuilder().build());
  mockIssueAPI.detectBddStyle.mockResolvedValue(
    new IssueDetectionBuilder().withDetectorId('issue-bdd-style').build()
  );
  mockIssueAPI.detectAuthorProportion.mockResolvedValue(
    new IssueAuthorProportionBuilder().build()
  );
  mockIssueAPI.detectSpikeProportion.mockResolvedValue(
    new IssueDetectionBuilder().withDetectorId('issue-spike-proportion').withEmpty().build()
  );
  mockIssueAPI.detectBugRatio.mockResolvedValue(
    new IssueDetectionBuilder().withDetectorId('issue-bug-ratio').build()
  );
  mockIssueAPI.detectScopeUpdates.mockResolvedValue(
    new IssueDetectionBuilder().withDetectorId('issue-scope-updates').build()
  );
  mockIssueAPI.detectCommitTicketLinkage.mockResolvedValue(
    new CommitTicketLinkageBuilder().build()
  );
}

describe('Issues Dashboard - User Journey', () => {
  beforeEach(() => {
    setupMockApiResponse();
  });

  it('renders the issues dashboard with all cards', async () => {
    const ui = await IssuesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui);

    expect(screen.getByText('Issue Summary')).toBeInTheDocument();
    expect(screen.getByText('Issue List')).toBeInTheDocument();
    expect(screen.getByText('BDD Style Issues')).toBeInTheDocument();
    expect(screen.getByText('Bug Ratio')).toBeInTheDocument();
    expect(screen.getByText('Spike Proportion')).toBeInTheDocument();
    expect(screen.getByText('Scope Updates')).toBeInTheDocument();
    expect(screen.getByText('Author Proportion')).toBeInTheDocument();
    expect(screen.getByText('Commit Ticket Linkage')).toBeInTheDocument();

    expect(screen.getByText('Provider: jira')).toBeInTheDocument();
    expect(screen.getByText('2 issues')).toBeInTheDocument();
    expect(screen.getByText('5 issues across 2 authors')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 commits reference a ticket')).toBeInTheDocument();
    expect(screen.getAllByText('SMM-1 Add checkout flow').length).toBeGreaterThan(0);
  });

  it('handles API failure gracefully with an error message', async () => {
    const suppression = suppressConsoleError();
    mockIssueAPI.metrics.mockRejectedValue(new Error('fail'));
    mockIssueAPI.detectBddStyle.mockRejectedValue(new Error('fail'));
    mockIssueAPI.detectAuthorProportion.mockRejectedValue(new Error('fail'));
    mockIssueAPI.detectSpikeProportion.mockRejectedValue(new Error('fail'));
    mockIssueAPI.detectBugRatio.mockRejectedValue(new Error('fail'));
    mockIssueAPI.detectScopeUpdates.mockRejectedValue(new Error('fail'));
    mockIssueAPI.detectCommitTicketLinkage.mockRejectedValue(new Error('fail'));

    const ui = await IssuesPage({ searchParams: Promise.resolve({}) });
    renderWithProviders(ui);

    expect(screen.getByText('Failed to load issue data.')).toBeInTheDocument();
    expect(screen.queryByText('Issue Summary')).not.toBeInTheDocument();
    suppression.restore();
  });
});
