import { promises as fs } from 'fs';
import path from 'path';
import type { Logger } from '@smmachine/utils';
import type { EnvironmentConfiguration, Repository } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import type { TestSmellProviderRegistry } from '../test-smells-provider-factory';
import { TestFileDiscovery } from '../test-file-discovery';
import type {
  TestSmellFileAnalysis,
  TestSmellFramework,
  TestSmellLanguage,
  TestSmellTimestampedStore,
} from '../types';

export interface TestSmellFetchOptions {
  repositoryPath?: string;
  language?: TestSmellLanguage;
  framework?: TestSmellFramework;
  includePatterns?: string | string[];
  ignorePatterns?: string | string[];
  limit?: number;
}

export interface TestSmellFetchRepository {
  fetchTestSmells(options?: TestSmellFetchOptions): Promise<TestSmellFileAnalysis[]>;
}

export class CachedTestSmellFetchRepository implements TestSmellFetchRepository {
  private readonly testSmellsRepository: Repository<
    TestSmellTimestampedStore<TestSmellFileAnalysis[]>
  >;

  constructor(
    private readonly providers: TestSmellProviderRegistry,
    private readonly configuration: EnvironmentConfiguration,
    private readonly logger: Logger,
    private readonly discovery: TestFileDiscovery = new TestFileDiscovery()
  ) {
    this.testSmellsRepository = RepositoryFactory.create<
      TestSmellTimestampedStore<TestSmellFileAnalysis[]>
    >(
      path.join(this.configuration.getTestSmellsPath(), 'test-smells.json'),
      this.logger,
      this.configuration
    );
  }

  async fetchTestSmells(options: TestSmellFetchOptions = {}): Promise<TestSmellFileAnalysis[]> {
    const repositoryPath = this.resolveRepositoryPath(options.repositoryPath);
    const files = await this.discovery.discover({
      repositoryPath,
      language: options.language,
      framework: options.framework,
      includePatterns: options.includePatterns,
      ignorePatterns: options.ignorePatterns,
      limit: options.limit,
    });

    this.logger.info(`Analyzing ${files.length} test files in ${repositoryPath}`);

    const analyses: TestSmellFileAnalysis[] = [];

    for (const file of files) {
      analyses.push(await this.analyzeFile(file));
    }

    await this.persist(analyses);

    return analyses;
  }

  private async analyzeFile(file: {
    filePath: string;
    absolutePath: string;
    language: TestSmellLanguage;
    framework: TestSmellFramework;
  }): Promise<TestSmellFileAnalysis> {
    const provider = this.providers.findForTarget(file.language, file.framework);

    if (!provider) {
      return {
        filePath: file.filePath,
        language: file.language,
        framework: file.framework,
        tests: [],
        error: `no test smell provider supports ${file.language} with ${file.framework}`,
      };
    }

    try {
      const testFileContent = await fs.readFile(file.absolutePath, 'utf8');
      const result = await provider.detectFileTestSmells({
        language: file.language,
        framework: file.framework,
        testFileContent,
      });

      return {
        filePath: file.filePath,
        language: file.language,
        framework: file.framework,
        tests: result.tests,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`${provider.provider} failed to analyze ${file.filePath}: ${message}`);

      return {
        filePath: file.filePath,
        language: file.language,
        framework: file.framework,
        tests: [],
        error: message,
      };
    }
  }

  private async persist(analyses: TestSmellFileAnalysis[]): Promise<void> {
    const existing = await this.testSmellsRepository.load();
    const store: TestSmellTimestampedStore<TestSmellFileAnalysis[]> =
      existing && Array.isArray(existing.entries) ? existing : { entries: [] };

    store.entries.push({ fetchedAt: new Date().toISOString(), data: analyses });
    await this.testSmellsRepository.save(store);
  }

  private resolveRepositoryPath(override?: string): string {
    const repositoryPath = override ?? this.configuration.gitRepositoryLocation;

    if (!repositoryPath) {
      throw new Error('Git repository location is required for test smell detection');
    }

    return path.resolve(repositoryPath);
  }
}
