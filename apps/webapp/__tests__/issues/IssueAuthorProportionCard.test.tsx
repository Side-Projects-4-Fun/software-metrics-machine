import { screen } from '@testing-library/react';
import { IssueAuthorProportionCard } from '@/components/charts/issues/IssueAuthorProportionCard';
import { IssueAuthorProportionBuilder } from '../builders/api-response/issue-author-proportion.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('IssueAuthorProportionCard', () => {
  it('renders author rows and summary chips', () => {
    renderWithProviders(
      <IssueAuthorProportionCard report={new IssueAuthorProportionBuilder().build()} />
    );

    expect(screen.getByText('Author Proportion')).toBeInTheDocument();
    expect(screen.getByText('5 issues across 2 authors')).toBeInTheDocument();
    expect(screen.getByText('Top author: alice (60.00%)')).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('60.00%')).toBeInTheDocument();
    expect(screen.getByText('bob')).toBeInTheDocument();
    expect(screen.getByText('40.00%')).toBeInTheDocument();
  });

  it('warns about unknown author tickets', () => {
    renderWithProviders(
      <IssueAuthorProportionCard
        report={new IssueAuthorProportionBuilder()
          .withSummary({ unknownAuthorTickets: 2 })
          .build()}
      />
    );

    expect(screen.getByText('Unknown author: 2 issues')).toBeInTheDocument();
  });

  it('shows an empty state when there are no matched rows', () => {
    renderWithProviders(
      <IssueAuthorProportionCard report={new IssueAuthorProportionBuilder().withEmpty().build()} />
    );

    expect(screen.getByText('No issues fetched for the selected window.')).toBeInTheDocument();
    expect(screen.getByText('0 issues across 0 authors')).toBeInTheDocument();
  });

  it('shows an empty state for a null report', () => {
    renderWithProviders(<IssueAuthorProportionCard report={null} />);

    expect(screen.getByText('No issues fetched for the selected window.')).toBeInTheDocument();
  });
});
