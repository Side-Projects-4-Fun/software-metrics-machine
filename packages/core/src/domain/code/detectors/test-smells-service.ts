import type { DetectionReport } from '../../../detectors';
import type {
  TestSmellFileAnalysis,
  TestSmellFramework,
  TestSmellLanguage,
} from '../../../providers/test-smells/types';
import type {
  ITestSmellFetchRepository,
  TestSmellFetchOptions,
} from '../../../providers/test-smells/repositories/test-smells-fetch-repository';
import type { TestSmellRepository } from '../../../providers/test-smells/repositories/test-smells-repository';
import { TestSmellsDetector } from './test-smells-detector';
import type { AnalyzedTest } from './test-smells-detector';

export interface TestSmellDetectionOptions extends TestSmellFetchOptions {
  refresh?: boolean;
}

export class TestSmellsService {
  private readonly detector = new TestSmellsDetector();

  constructor(
    private readonly fetchRepository: ITestSmellFetchRepository,
    private readonly readRepository: TestSmellRepository
  ) {}

  async detectTestSmells(
    options: TestSmellDetectionOptions = {}
  ): Promise<DetectionReport<AnalyzedTest>> {
    const cached = options.refresh
      ? []
      : await this.readRepository.loadTestSmells({
          language: options.language,
          framework: options.framework,
        });
    const files: TestSmellFileAnalysis[] =
      cached.length > 0 ? cached : await this.fetchRepository.fetchTestSmells(options);

    return this.detector.detect(files);
  }

  async getTestSmells(
    options: { language?: TestSmellLanguage; framework?: TestSmellFramework } = {}
  ): Promise<DetectionReport<AnalyzedTest>> {
    const files = await this.readRepository.loadTestSmells(options);
    return this.detector.detect(files);
  }

  async fetchTestSmells(options: TestSmellFetchOptions = {}): Promise<TestSmellFileAnalysis[]> {
    return this.fetchRepository.fetchTestSmells(options);
  }
}
