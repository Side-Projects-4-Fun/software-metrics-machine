export type TestSmellLanguage = string;

export type TestSmellFramework = string;

export type TestSmellName = string;

export const TEST_SMELL_LANGUAGES = [
  'csharp',
  'java',
  'javascript',
  'typescript',
  'python',
] as const;

export const TEST_SMELL_FRAMEWORKS = ['xunit', 'junit', 'jest', 'pytest', 'unittest'] as const;

export const DEFAULT_TEST_SMELL_FRAMEWORKS: Record<string, TestSmellFramework> = {
  csharp: 'xunit',
  java: 'junit',
  javascript: 'jest',
  typescript: 'jest',
  python: 'pytest',
};

export interface TestSmellLocation {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

export interface TestSmellOccurrence extends TestSmellLocation {
  name: TestSmellName;
}

export interface TestSmellTestAnalysis {
  name: string;
  suiteName: string;
  startLine: number;
  endLine: number;
  smells: TestSmellOccurrence[];
}

export interface TestSmellFileAnalysis {
  filePath: string;
  language: TestSmellLanguage;
  framework: TestSmellFramework;
  tests: TestSmellTestAnalysis[];
  error?: string;
}

export interface TestSmellDetectFileInput {
  language: TestSmellLanguage;
  framework: TestSmellFramework;
  testFileContent: string;
}

export interface TestSmellFileResult {
  tests: TestSmellTestAnalysis[];
}

export interface TestSmellTarget {
  language: TestSmellLanguage;
  framework: TestSmellFramework;
}

export interface TestSmellTimestampedEntry<Payload> {
  fetchedAt: string;
  data: Payload;
}

export interface TestSmellTimestampedStore<Payload> {
  entries: TestSmellTimestampedEntry<Payload>[];
}

export function extractLatestTestSmellData<Payload>(
  raw: TestSmellTimestampedStore<Payload> | null
): Payload | undefined {
  if (!raw) {
    return undefined;
  }

  const entries = Array.isArray(raw.entries) ? raw.entries : [];
  return entries[entries.length - 1]?.data;
}
