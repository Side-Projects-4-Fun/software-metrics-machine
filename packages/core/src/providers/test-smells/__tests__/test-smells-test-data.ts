import type { TestSmellFileAnalysis, TestSmellOccurrence, TestSmellTestAnalysis } from '../types';

export function buildSmell(
  name: string,
  overrides: Partial<TestSmellOccurrence> = {}
): TestSmellOccurrence {
  return {
    name,
    startLine: 10,
    startColumn: 1,
    endLine: 10,
    endColumn: 20,
    ...overrides,
  };
}

export function buildTestAnalysis(
  overrides: Partial<TestSmellTestAnalysis> = {}
): TestSmellTestAnalysis {
  return {
    name: 'does something',
    suiteName: 'suite',
    startLine: 5,
    endLine: 15,
    smells: [],
    ...overrides,
  };
}

export function buildFileAnalysis(
  overrides: Partial<TestSmellFileAnalysis> = {}
): TestSmellFileAnalysis {
  return {
    filePath: 'src/example.spec.ts',
    language: 'typescript',
    framework: 'jest',
    tests: [],
    ...overrides,
  };
}
