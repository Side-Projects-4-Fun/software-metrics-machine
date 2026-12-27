import { screen } from '@testing-library/react';
import { IssueDetectionCard } from '@/components/charts/issues/IssueDetectionCard';
import { IssueDetectionBuilder } from '../builders/api-response/issue-detection.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('IssueDetectionCard', () => {
  it('renders matched issues with evidence', () => {
    renderWithProviders(
      <IssueDetectionCard
        title="BDD Style Issues"
        description="Issues whose description follows BDD style with Given, When, and Then clauses."
        metric="issue-bdd-style"
        report={new IssueDetectionBuilder().build()}
      />
    );

    expect(screen.getByText('BDD Style Issues')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Issues whose description follows BDD style with Given, When, and Then clauses.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('1 of 2 issues match')).toBeInTheDocument();
    expect(screen.getByText('50.00% match rate')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'SMM-1 Add checkout flow' })).toHaveAttribute(
      'href',
      'https://jira.example.com/browse/SMM-1'
    );
    expect(
      screen.getByText('Description includes Given, When, and Then clauses.')
    ).toBeInTheDocument();
  });

  it('shows an empty state when there are no issues', () => {
    renderWithProviders(
      <IssueDetectionCard
        title="BDD Style Issues"
        description="Issues whose description follows BDD style with Given, When, and Then clauses."
        metric="issue-bdd-style"
        report={new IssueDetectionBuilder().withEmpty().build()}
      />
    );

    expect(screen.getByText('No issues fetched for the selected window.')).toBeInTheDocument();
    expect(screen.getByText('n/a match rate')).toBeInTheDocument();
  });

  it('shows a no matches state when nothing matches', () => {
    renderWithProviders(
      <IssueDetectionCard
        title="BDD Style Issues"
        description="Issues whose description follows BDD style with Given, When, and Then clauses."
        metric="issue-bdd-style"
        report={new IssueDetectionBuilder().withNoMatches().build()}
      />
    );

    expect(
      screen.getByText('No issues matched this detector for the selected window.')
    ).toBeInTheDocument();
    expect(screen.getByText('0 of 2 issues match')).toBeInTheDocument();
  });

  it('caps matched rows at 50 with a caption', () => {
    renderWithProviders(
      <IssueDetectionCard
        title="BDD Style Issues"
        description="Issues whose description follows BDD style with Given, When, and Then clauses."
        metric="issue-bdd-style"
        report={new IssueDetectionBuilder().withMatchedCount(55).build()}
      />
    );

    expect(screen.getByText('Showing first 50 of 55 matches')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(51);
  });

  it('shows an empty state for a null report', () => {
    renderWithProviders(
      <IssueDetectionCard
        title="BDD Style Issues"
        description="Issues whose description follows BDD style with Given, When, and Then clauses."
        metric="issue-bdd-style"
        report={null}
      />
    );

    expect(screen.getByText('No issues fetched for the selected window.')).toBeInTheDocument();
  });
});
