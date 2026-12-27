import { screen } from '@testing-library/react';
import { CommitTicketLinkageCard } from '@/components/charts/issues/CommitTicketLinkageCard';
import { CommitTicketLinkageBuilder } from '../builders/api-response/commit-ticket-linkage.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('CommitTicketLinkageCard', () => {
  it('renders linkage chips, matched commits, and ticket link counts', () => {
    renderWithProviders(
      <CommitTicketLinkageCard report={new CommitTicketLinkageBuilder().build()} />
    );

    expect(screen.getByText('Commit Ticket Linkage')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Commits whose message references a ticket in the configured issue tracker.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('1 of 2 commits reference a ticket')).toBeInTheDocument();
    expect(screen.getByText('50.00% linked')).toBeInTheDocument();
    expect(screen.getByText('1 unlinked')).toBeInTheDocument();
    expect(screen.getByText('a1b2c3d SMM-1 add checkout flow')).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getAllByText('SMM-1')).toHaveLength(2);
    expect(screen.getByText('Ticket link counts')).toBeInTheDocument();
  });

  it('shows an empty state when there are no commits', () => {
    renderWithProviders(
      <CommitTicketLinkageCard report={new CommitTicketLinkageBuilder().withEmpty().build()} />
    );

    expect(screen.getByText('No commits fetched for the linkage analysis.')).toBeInTheDocument();
    expect(screen.getByText('0 of 0 commits reference a ticket')).toBeInTheDocument();
    expect(screen.getByText('n/a linked')).toBeInTheDocument();
  });

  it('shows an empty state for a null report', () => {
    renderWithProviders(<CommitTicketLinkageCard report={null} />);

    expect(screen.getByText('No commits fetched for the linkage analysis.')).toBeInTheDocument();
  });
});
