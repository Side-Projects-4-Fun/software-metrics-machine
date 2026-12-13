import { screen } from '@testing-library/react';
import DescriptionQualityCard from '@/components/charts/change-requests/DescriptionQualityCard';
import { ChangeRequestDescriptionQualityBuilder } from '../builders/api-response/change-request-description-quality.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('DescriptionQualityCard', () => {
  it('renders KPI tiles, signal coverage and the lowest scoring change requests', () => {
    const data = new ChangeRequestDescriptionQualityBuilder()
      .withTotalChangeRequests(8)
      .withDescriptionCount(6)
      .withMissingDescription(2)
      .withAverageScore(62.5)
      .withMedianScore(70)
      .withGradeDistribution({ excellent: 2, good: 3, fair: 1, poor: 0, missing: 2 })
      .withSignalCoverage([
        {
          id: 'length',
          label: 'Description length',
          weight: 20,
          withSignal: 6,
          withoutSignal: 2,
          coverage: 80,
        },
      ])
      .withLowestScoring([
        {
          id: 12,
          number: 12,
          title: 'Fix login bug',
          author: 'alice',
          url: 'https://example.com/change-requests/12',
          score: 20,
          grade: 'poor',
          wordCount: 3,
          characterCount: 15,
          signals: [],
          missingSignals: ['testing'],
        },
      ])
      .build();

    renderWithProviders(<DescriptionQualityCard data={data} />);

    expect(screen.getByText('Change Request Description Quality')).toBeInTheDocument();
    expect(screen.getByText('62.5')).toBeInTheDocument();
    expect(screen.getByText('25.0%')).toBeInTheDocument();
    expect(screen.getByText('62.5%')).toBeInTheDocument();
    expect(screen.getByText('Description length')).toBeInTheDocument();
    expect(screen.getByText('80.0%')).toBeInTheDocument();

    const lowestScoringLink = screen.getByRole('link', { name: /Fix login bug/ });
    expect(lowestScoringLink).toHaveAttribute(
      'href',
      'https://example.com/change-requests/12'
    );
    expect(lowestScoringLink).toHaveAttribute('target', '_blank');
    expect(lowestScoringLink).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
