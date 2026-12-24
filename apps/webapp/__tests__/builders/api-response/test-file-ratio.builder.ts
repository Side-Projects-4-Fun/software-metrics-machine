import type { OneToOneTestFilesDetectionReport } from '@/server/api/sourceCode';

type OneToOneTestFilesSummary = NonNullable<OneToOneTestFilesDetectionReport['summary']>;

export class TestFileRatioBuilder {
  private data: OneToOneTestFilesDetectionReport = {
    detectorId: 'code-one-to-one-test-files',
    namespace: 'code',
    total: 3,
    matchedCount: 2,
    unmatchedCount: 1,
    matchRate: 0.6667,
    matchPercent: 66.67,
    matched: [
      {
        item: {
          productionFile: 'src/cart.ts',
          testFiles: ['src/cart.test.ts'],
          testFileCount: 1,
          isOneToOne: true,
        },
        evidence: {
          description: 'src/cart.ts is tested by exactly one test file: src/cart.test.ts',
        },
      },
      {
        item: {
          productionFile: 'src/inventory.ts',
          testFiles: ['src/inventory.spec.ts'],
          testFileCount: 1,
          isOneToOne: true,
        },
        evidence: {
          description: 'src/inventory.ts is tested by exactly one test file: src/inventory.spec.ts',
        },
      },
    ],
    unmatched: [
      {
        productionFile: 'src/pricing.ts',
        testFiles: [],
        testFileCount: 0,
        isOneToOne: false,
      },
    ],
    summary: {
      totalProductionFiles: 3,
      totalTestFiles: 2,
      oneToOnePairs: 2,
      oneToOnePercent: 66.67,
      productionFilesWithoutTests: 1,
      productionFilesWithMultipleTests: 0,
      orphanTestFileCount: 1,
      orphanTestFiles: ['tests/test_helper.py'],
      testFilesPerProductionFile: 0.67,
    },
  };

  withSummary(overrides: Partial<OneToOneTestFilesSummary>): this {
    this.data.summary = { ...this.data.summary!, ...overrides };
    return this;
  }

  withUnmatched(unmatched: OneToOneTestFilesDetectionReport['unmatched']): this {
    this.data.unmatched = unmatched.map((item) => ({ ...item, testFiles: [...item.testFiles] }));
    return this;
  }

  withEmpty(): this {
    this.data = {
      ...this.data,
      total: 0,
      matchedCount: 0,
      unmatchedCount: 0,
      matchRate: Number.NaN,
      matchPercent: Number.NaN,
      matched: [],
      unmatched: [],
      summary: {
        totalProductionFiles: 0,
        totalTestFiles: 0,
        oneToOnePairs: 0,
        oneToOnePercent: Number.NaN,
        productionFilesWithoutTests: 0,
        productionFilesWithMultipleTests: 0,
        orphanTestFileCount: 0,
        orphanTestFiles: [],
        testFilesPerProductionFile: 0,
      },
    };
    return this;
  }

  build(): OneToOneTestFilesDetectionReport {
    return {
      ...this.data,
      matched: this.data.matched.map((match) => ({
        ...match,
        item: { ...match.item, testFiles: [...match.item.testFiles] },
        evidence: { ...match.evidence },
      })),
      unmatched: this.data.unmatched.map((item) => ({
        ...item,
        testFiles: [...item.testFiles],
      })),
      ...(this.data.summary
        ? {
            summary: {
              ...this.data.summary,
              orphanTestFiles: [...this.data.summary.orphanTestFiles],
            },
          }
        : {}),
    };
  }
}
