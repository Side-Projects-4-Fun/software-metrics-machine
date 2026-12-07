import { screen } from '@testing-library/react';
import { TestSmellsCard } from '@/components/charts/source-code/TestSmellsCard';
import type { TestSmellsDetectionReport } from '@/server/api/sourceCode';
import { renderWithProviders } from '../utils/test-providers';

function buildReport(
  overrides: Partial<TestSmellsDetectionReport> = {}
): TestSmellsDetectionReport {
  return {
    detectorId: 'code-test-smells',
    namespace: 'code',
    total: 2,
    matchedCount: 1,
    unmatchedCount: 1,
    matchRate: 0.5,
    matchPercent: 50,
    matched: [
      {
        item: {
          filePath: 'src/app.spec.ts',
          language: 'typescript',
          framework: 'jest',
          suiteName: 'App',
          testName: 'adds numbers',
          startLine: 3,
          endLine: 9,
          smells: [
            {
              name: 'AssertionRoulette',
              startLine: 5,
              startColumn: 3,
              endLine: 5,
              endColumn: 30,
            },
            {
              name: 'UnknownTest',
              startLine: 6,
              startColumn: 3,
              endLine: 6,
              endColumn: 20,
            },
          ],
        },
        evidence: { description: 'adds numbers has smells' },
      },
    ],
    unmatched: [],
    summary: {
      filesAnalyzed: 1,
      failedFiles: 0,
      testsAnalyzed: 2,
      testsWithSmells: 1,
      smellCount: 2,
      smellsPerTest: 1,
      smellCounts: { AssertionRoulette: 1, UnknownTest: 1, EmptyTest: 0 },
      topSmell: 'AssertionRoulette',
    },
    ...overrides,
  };
}

describe('TestSmellsCard', () => {
  it('renders the smell totals and per-type breakdown', () => {
    renderWithProviders(<TestSmellsCard report={buildReport()} />);

    expect(screen.getByText('Test Smells')).toBeInTheDocument();
    expect(screen.getByText('2 smells')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 tests affected')).toBeInTheDocument();
    expect(screen.getByText('1.00 smells per test')).toBeInTheDocument();
    expect(screen.getAllByText('AssertionRoulette').length).toBeGreaterThan(0);
    expect(screen.getAllByText('UnknownTest').length).toBeGreaterThan(0);
  });

  it('renders the tests that contain smells', () => {
    renderWithProviders(<TestSmellsCard report={buildReport()} />);

    expect(screen.getByText('adds numbers')).toBeInTheDocument();
    expect(screen.getByText('src/app.spec.ts')).toBeInTheDocument();
    expect(screen.getByText('App')).toBeInTheDocument();
  });

  it('shows the empty state when no smells were detected', () => {
    renderWithProviders(
      <TestSmellsCard
        report={buildReport({
          matched: [],
          matchedCount: 0,
          total: 0,
          summary: {
            filesAnalyzed: 0,
            failedFiles: 0,
            testsAnalyzed: 0,
            testsWithSmells: 0,
            smellCount: 0,
            smellsPerTest: 0,
            smellCounts: {},
          },
        })}
      />
    );

    expect(
      screen.getByText('No test smells detected in the persisted analysis.')
    ).toBeInTheDocument();
  });

  it('warns when the test-smell provider failed to analyze files', () => {
    renderWithProviders(
      <TestSmellsCard
        report={buildReport({
          summary: {
            filesAnalyzed: 2,
            failedFiles: 1,
            testsAnalyzed: 0,
            testsWithSmells: 0,
            smellCount: 0,
            smellsPerTest: 0,
            smellCounts: {},
          },
        })}
      />
    );

    expect(screen.getByText(/1 test file\(s\) could not be analyzed/)).toBeInTheDocument();
  });
});
