import { screen } from '@testing-library/react';
import { IssueListCard } from '@/components/charts/issues/IssueListCard';
import { IssueMetricsBuilder } from '../builders/api-response/issue-metrics.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('IssueListCard', () => {
  it('renders issues sorted newest first with links, authors, and labels', () => {
    const metrics = new IssueMetricsBuilder().build();
    renderWithProviders(
      <IssueListCard issues={metrics.issues} totalIssues={metrics.totalIssues} />
    );

    expect(screen.getByText('Issue List')).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('SMM-1 Add checkout flow');
    expect(rows[2]).toHaveTextContent('SMM-2 Fix payment retry');
    expect(screen.getByRole('link', { name: 'SMM-1 Add checkout flow' })).toHaveAttribute(
      'href',
      'https://jira.example.com/browse/SMM-1'
    );
    expect(screen.getByText('bob')).toBeInTheDocument();
    expect(screen.getByText('bug')).toBeInTheDocument();
    expect(screen.getByText('payments')).toBeInTheDocument();
    expect(screen.getByText('2026-01-05T10:00:00Z')).toBeInTheDocument();
  });

  it('falls back to Unknown when the author and assignee are missing', () => {
    const metrics = new IssueMetricsBuilder().withUnassignedIssue().build();
    renderWithProviders(
      <IssueListCard issues={metrics.issues} totalIssues={metrics.totalIssues} />
    );

    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  it('caps the list at 100 rows and shows a caption', () => {
    const metrics = new IssueMetricsBuilder().withIssueCount(120).build();
    renderWithProviders(
      <IssueListCard issues={metrics.issues} totalIssues={metrics.totalIssues} />
    );

    expect(screen.getByText('Showing first 100 of 120 issues')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(101);
  });

  it('shows an empty state when there are no issues', () => {
    const metrics = new IssueMetricsBuilder().withEmpty().build();
    renderWithProviders(
      <IssueListCard issues={metrics.issues} totalIssues={metrics.totalIssues} />
    );

    expect(screen.getByText('No issues fetched for the selected window.')).toBeInTheDocument();
  });
});
