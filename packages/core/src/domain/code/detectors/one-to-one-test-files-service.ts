import type { EnvironmentConfiguration } from '../../../infrastructure';
import type { DetectionReport } from '../../../detectors';
import type { PatternList } from '../pattern-filters';
import { RepositoryFileDiscovery } from './repository-file-discovery';
import {
  OneToOneTestFilesDetector,
  type ProductionFileTestMapping,
} from './one-to-one-test-files-detector';

export interface OneToOneTestFilesOptions {
  repositoryPath?: string;
  includePatterns?: PatternList;
  ignorePatterns?: PatternList;
}

export class OneToOneTestFilesService {
  private readonly detector = new OneToOneTestFilesDetector();
  private readonly discovery = new RepositoryFileDiscovery();

  constructor(private readonly configuration: EnvironmentConfiguration) {}

  async detectOneToOneTestFiles(
    options: OneToOneTestFilesOptions = {}
  ): Promise<DetectionReport<ProductionFileTestMapping>> {
    const repositoryPath = options.repositoryPath ?? this.configuration.gitRepositoryLocation;

    if (!repositoryPath) {
      throw new Error('Git repository location is required for the one-to-one test files detector');
    }

    const files = await this.discovery.discover({
      repositoryPath,
      includePatterns: options.includePatterns,
      ignorePatterns: options.ignorePatterns,
    });

    return this.detector.detect(files);
  }
}
