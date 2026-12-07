import { describe, expect, it } from 'vitest';
import { TestSmellsDetector } from '../test-smells-detector';
import {
  buildFileAnalysis,
  buildSmell,
  buildTestAnalysis,
} from '../../../../providers/test-smells/__tests__/test-smells-test-data';

describe('TestSmellsDetector', () => {
  const detector = new TestSmellsDetector();

  function reports(): Parameters<TestSmellsDetector['detect']>[0] {
    return [
      buildFileAnalysis({
        filePath: 'src/a.spec.ts',
        tests: [
          buildTestAnalysis({
            name: 'has two smells',
            smells: [buildSmell('AssertionRoulette'), buildSmell('UnknownTest')],
          }),
          buildTestAnalysis({ name: 'is clean' }),
        ],
      }),
      buildFileAnalysis({
        filePath: 'src/b.spec.ts',
        tests: [
          buildTestAnalysis({
            name: 'has one smell',
            suiteName: 'other suite',
            smells: [buildSmell('AssertionRoulette')],
          }),
        ],
      }),
    ];
  }

  it('counts every detected test smell occurrence', () => {
    const report = detector.detect(reports());

    expect(report.total).toBe(3);
    expect(report.matchedCount).toBe(2);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(66.67);
    expect(report.summary).toMatchObject({
      filesAnalyzed: 2,
      failedFiles: 0,
      testsAnalyzed: 3,
      testsWithSmells: 2,
      smellCount: 3,
      smellsPerTest: 1,
      topSmell: 'AssertionRoulette',
    });
  });

  it('returns a per-type breakdown of the detected smells', () => {
    const report = detector.detect(reports());
    const smellCounts = report.summary?.smellCounts as Record<string, number>;

    expect(smellCounts.AssertionRoulette).toBe(2);
    expect(smellCounts.UnknownTest).toBe(1);
    expect(smellCounts.EmptyTest).toBeUndefined();
  });

  it('builds evidence that names the test, file and smell types', () => {
    const report = detector.detect(reports());

    expect(report.matched[0].evidence.description).toBe(
      'has two smells in src/a.spec.ts has 2 test smell(s): AssertionRoulette, UnknownTest'
    );
    expect(report.matched[0].evidence.details).toMatchObject({
      filePath: 'src/a.spec.ts',
      suiteName: 'suite',
      testName: 'has two smells',
    });
  });

  it('keeps clean tests in unmatched', () => {
    const report = detector.detect(reports());

    expect(report.unmatched.map((test) => test.testName)).toEqual(['is clean']);
  });

  it('counts files that AromaDr could not analyze', () => {
    const report = detector.detect([
      buildFileAnalysis({ tests: [buildTestAnalysis()] }),
      buildFileAnalysis({ filePath: 'src/broken.spec.ts', tests: [], error: 'parse error' }),
    ]);

    expect(report.summary).toMatchObject({
      filesAnalyzed: 2,
      failedFiles: 1,
      testsAnalyzed: 1,
      smellCount: 0,
    });
  });

  it('returns an empty report when there are no tests', () => {
    const report = detector.detect([]);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      filesAnalyzed: 0,
      testsAnalyzed: 0,
      smellCount: 0,
      smellsPerTest: 0,
    });
    expect(report.summary?.topSmell).toBeUndefined();
  });
});
