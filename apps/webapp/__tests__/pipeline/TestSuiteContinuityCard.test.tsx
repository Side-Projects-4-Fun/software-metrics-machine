import { screen } from '@testing-library/react';
import TestSuiteContinuityCard from '@/components/charts/pipeline/TestSuiteContinuityCard';
import { TestSuiteContinuityBuilder } from '../builders/api-response/test-suite-continuity.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('TestSuiteContinuityCard', () => {
  it('renders continuous and non-continuous test targets', () => {
    renderWithProviders(
      <TestSuiteContinuityCard data={new TestSuiteContinuityBuilder().build()} />
    );

    expect(screen.getByText('Test Suite Continuity')).toBeInTheDocument();
    expect(screen.getByText('50.00%')).toBeInTheDocument();
    expect(screen.getByText('Minimum coverage threshold: 100.00%')).toBeInTheDocument();
    expect(screen.getByText('unit (test)')).toBeInTheDocument();
    expect(screen.getByText('3 of 3 runs contain the job')).toBeInTheDocument();
    expect(screen.getByText('accessibility (a11y)')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 runs contain the job')).toBeInTheDocument();
  });

  it('renders targets without matching workflow runs', () => {
    renderWithProviders(
      <TestSuiteContinuityCard
        data={new TestSuiteContinuityBuilder()
          .withUnmatched([
            {
              workflowPath: '.github/workflows/ci.yml',
              jobName: 'regression',
              kind: 'regression',
              runs: 0,
              runsWithJob: 0,
              runCoverage: 0,
              missingRuns: 0,
              hasRuns: false,
              isContinuous: false,
            },
          ])
          .withSummary({ targetsWithoutRuns: 1 })
          .build()}
      />
    );

    expect(screen.getByText('Targets without runs')).toBeInTheDocument();
    expect(screen.getByText('regression (regression)')).toBeInTheDocument();
    expect(screen.getByText('no matching workflow runs')).toBeInTheDocument();
  });

  it('shows the empty state when no targets are configured', () => {
    renderWithProviders(
      <TestSuiteContinuityCard data={new TestSuiteContinuityBuilder().withEmpty().build()} />
    );

    expect(
      screen.getByText('No continuously executed test targets detected in the selected window.')
    ).toBeInTheDocument();
  });
});
