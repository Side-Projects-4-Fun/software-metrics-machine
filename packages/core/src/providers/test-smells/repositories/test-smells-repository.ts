import type { IRepository } from '../../../infrastructure';
import {
  extractLatestTestSmellData,
  type TestSmellFileAnalysis,
  type TestSmellFramework,
  type TestSmellLanguage,
  type TestSmellTimestampedEntry,
  type TestSmellTimestampedStore,
} from '../types';

export interface TestSmellReadFilters {
  language?: TestSmellLanguage;
  framework?: TestSmellFramework;
}

export class TestSmellRepository {
  constructor(
    private readonly testSmellsRepository: IRepository<
      TestSmellTimestampedStore<TestSmellFileAnalysis[]>
    >
  ) {}

  async loadTestSmells(filters: TestSmellReadFilters = {}): Promise<TestSmellFileAnalysis[]> {
    const store = await this.testSmellsRepository.load();
    const analyses = extractLatestTestSmellData(store) ?? [];

    return analyses.filter(
      (analysis) =>
        (!filters.language || analysis.language === filters.language) &&
        (!filters.framework || analysis.framework === filters.framework)
    );
  }

  async loadTestSmellsEntries(): Promise<TestSmellTimestampedEntry<TestSmellFileAnalysis[]>[]> {
    const store = await this.testSmellsRepository.load();

    if (!store) {
      return [];
    }

    return Array.isArray(store.entries) ? store.entries : [];
  }
}
