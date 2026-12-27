import { screen } from '@testing-library/react';
import { IssueSummaryCard } from '@/components/charts/issues/IssueSummaryCard';
import { IssueMetricsBuilder } from '../builders/api-response/issue-metrics.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('IssueSummaryCard', () => {
  it('renders provider, total issues, and status breakdown', () => {
    renderWithProviders(<IssueSummaryCard data={new IssueMetricsBuilder().build()} />);

    expect(screen.getByText('Issue Summary')).toBeInTheDocument();
    expect(screen.getByText('Provider: jira')).toBeInTheDocument();
    expect(screen.getByText('2 issues')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('shows an empty state when there are no issues', () => {
    renderWithProviders(
      <IssueSummaryCard data={new IssueMetricsBuilder().withEmpty().build()} />
    );

    expect(screen.getByText('No issues fetched for the selected window.')).toBeInTheDocument();
    expect(screen.getByText('0 issues')).toBeInTheDocument();
  });

  it('handles a null dataset', () => {
    renderWithProviders(<IssueSummaryCard data={null} />);

    expect(screen.getByText('Provider: unknown')).toBeInTheDocument();
    expect(screen.getByText('No issues fetched for the selected window.')).toBeInTheDocument();
  });
});
