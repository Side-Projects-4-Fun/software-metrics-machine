import type { TestSmellDetectFileInput, TestSmellFileResult, TestSmellTarget } from './types';

export type TestSmellProviderId = 'aromadr';

export interface TestSmellProvider {
  readonly provider: TestSmellProviderId;
  readonly targets: readonly TestSmellTarget[];
  detectFileTestSmells(input: TestSmellDetectFileInput): Promise<TestSmellFileResult>;
}
