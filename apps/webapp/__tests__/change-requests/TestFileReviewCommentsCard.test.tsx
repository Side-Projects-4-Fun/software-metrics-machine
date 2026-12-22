import { screen } from '@testing-library/react';
import { TestFileReviewCommentsCard } from '@/components/charts/change-requests/TestFileReviewCommentsCard';
import { TestFileReviewCommentsBuilder } from '../builders/api-response/test-file-review-comments.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('TestFileReviewCommentsCard', () => {
  it('renders the share and test files with review comments', () => {
    renderWithProviders(
      <TestFileReviewCommentsCard report={new TestFileReviewCommentsBuilder().build()} />
    );

    expect(screen.getByText('Test File Review Comments')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 review comments on test files')).toBeInTheDocument();
    expect(screen.getByText('50.00% test file share')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 change requests reviewed on tests')).toBeInTheDocument();
    expect(screen.getAllByText('src/cart.test.ts').length).toBeGreaterThan(0);
    expect(screen.getByText('#7 Add checkout flow')).toBeInTheDocument();
    expect(screen.getByText('Add a case for the empty cart.')).toBeInTheDocument();
  });

  it('shows an empty state when there are no review comments', () => {
    renderWithProviders(
      <TestFileReviewCommentsCard
        report={new TestFileReviewCommentsBuilder().withEmpty().build()}
      />
    );

    expect(
      screen.getByText('No review comments fetched for the selected window.')
    ).toBeInTheDocument();
    expect(screen.getByText('0 of 0 review comments on test files')).toBeInTheDocument();
  });

  it('warns about review comments without a file path', () => {
    renderWithProviders(
      <TestFileReviewCommentsCard
        report={new TestFileReviewCommentsBuilder().withSummary({ missingPathComments: 3 }).build()}
      />
    );

    expect(screen.getByText('3 comments without a file path')).toBeInTheDocument();
  });
});
