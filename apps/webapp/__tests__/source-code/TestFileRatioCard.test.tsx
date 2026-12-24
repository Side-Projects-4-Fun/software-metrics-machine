import { screen } from '@testing-library/react';
import { TestFileRatioCard } from '@/components/charts/source-code/TestFileRatioCard';
import { TestFileRatioBuilder } from '../builders/api-response/test-file-ratio.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('TestFileRatioCard', () => {
  it('renders the 1:1 proportion and unmatched production files', () => {
    renderWithProviders(<TestFileRatioCard report={new TestFileRatioBuilder().build()} />);

    expect(screen.getByText('1:1 Test File Mapping')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 production files mapped 1:1')).toBeInTheDocument();
    expect(screen.getByText('66.67% 1:1 proportion')).toBeInTheDocument();
    expect(screen.getByText('1 without tests')).toBeInTheDocument();
    expect(screen.getByText('0.67 test files per production file')).toBeInTheDocument();
    expect(screen.getByText('Production files not mapped 1:1')).toBeInTheDocument();
    expect(screen.getByText('src/pricing.ts')).toBeInTheDocument();
    expect(screen.getByText('No test files')).toBeInTheDocument();
    expect(screen.getByText('tests/test_helper.py')).toBeInTheDocument();
  });

  it('lists production files with multiple test files', () => {
    renderWithProviders(
      <TestFileRatioCard
        report={new TestFileRatioBuilder()
          .withUnmatched([
            {
              productionFile: 'src/checkout.ts',
              testFiles: ['src/checkout.spec.ts', 'src/checkout.test.ts'],
              testFileCount: 2,
              isOneToOne: false,
            },
          ])
          .withSummary({ productionFilesWithoutTests: 0, productionFilesWithMultipleTests: 1 })
          .build()}
      />
    );

    expect(screen.getByText('1 with multiple tests')).toBeInTheDocument();
    expect(screen.getByText('src/checkout.spec.ts, src/checkout.test.ts')).toBeInTheDocument();
  });

  it('shows an empty state when there are no production files', () => {
    renderWithProviders(
      <TestFileRatioCard report={new TestFileRatioBuilder().withEmpty().build()} />
    );

    expect(
      screen.getByText('No production files found in the selected repository scope.')
    ).toBeInTheDocument();
    expect(screen.getByText('0 of 0 production files mapped 1:1')).toBeInTheDocument();
  });
});
