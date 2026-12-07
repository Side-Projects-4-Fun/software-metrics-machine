import {
  buildDetectionReport,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
} from '../../../detectors';
import type {
  TestSmellFileAnalysis,
  TestSmellFramework,
  TestSmellLanguage,
  TestSmellName,
} from '../../../providers/test-smells/types';

export interface AnalyzedTestSmell {
  name: TestSmellName;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

export interface AnalyzedTest {
  filePath: string;
  language: TestSmellLanguage;
  framework: TestSmellFramework;
  suiteName: string;
  testName: string;
  startLine: number;
  endLine: number;
  smells: AnalyzedTestSmell[];
}

export class TestSmellsDetector implements Detector<AnalyzedTest, TestSmellFileAnalysis[]> {
  readonly id = 'code-test-smells';
  readonly namespace = 'code' as const;
  readonly description = 'Test smells detected in the test suite.';

  detect(files: TestSmellFileAnalysis[]): DetectionReport<AnalyzedTest> {
    const tests = files.flatMap((file) => this.toAnalyzedTests(file));
    const matched = tests.filter((test) => test.smells.length > 0);
    const unmatched = tests.filter((test) => test.smells.length === 0);
    const smellCounts = this.countSmells(tests);
    const smellCount = Object.values(smellCounts).reduce((total, count) => total + count, 0);
    const failedFiles = files.filter((file) => file.error !== undefined).length;
    const sortedCounts = Object.entries(smellCounts).sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0])
    );

    return buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: tests.length,
      matched: matched.map((test) => this.toMatch(test)),
      unmatched,
      summary: {
        filesAnalyzed: files.length,
        failedFiles,
        testsAnalyzed: tests.length,
        testsWithSmells: matched.length,
        smellCount,
        smellsPerTest: tests.length === 0 ? 0 : smellCount / tests.length,
        smellCounts,
        topSmell: smellCount === 0 ? undefined : sortedCounts[0]?.[0],
      },
    });
  }

  private toAnalyzedTests(file: TestSmellFileAnalysis): AnalyzedTest[] {
    return file.tests.map((test) => ({
      filePath: file.filePath,
      language: file.language,
      framework: file.framework,
      suiteName: test.suiteName,
      testName: test.name,
      startLine: test.startLine,
      endLine: test.endLine,
      smells: test.smells.map((smell) => ({
        name: smell.name,
        startLine: smell.startLine,
        startColumn: smell.startColumn,
        endLine: smell.endLine,
        endColumn: smell.endColumn,
      })),
    }));
  }

  private countSmells(tests: AnalyzedTest[]): Record<string, number> {
    const counts: Record<string, number> = {};

    for (const test of tests) {
      for (const smell of test.smells) {
        counts[smell.name] = (counts[smell.name] ?? 0) + 1;
      }
    }

    return counts;
  }

  private toMatch(test: AnalyzedTest): DetectionMatch<AnalyzedTest> {
    const smellNames = Array.from(new Set(test.smells.map((smell) => smell.name)));

    return {
      item: test,
      evidence: {
        description: `${test.testName} in ${test.filePath} has ${test.smells.length} test smell(s): ${smellNames.join(', ')}`,
        details: {
          filePath: test.filePath,
          suiteName: test.suiteName,
          testName: test.testName,
          smells: test.smells,
        },
      },
    };
  }
}
