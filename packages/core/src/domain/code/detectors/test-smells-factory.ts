import path from 'path';
import type { Logger } from '@smmachine/utils';
import type { Configuration } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import { TestSmellProviderFactory } from '../../../providers/test-smells/test-smells-provider-factory';
import { TestSmellFetchRepository } from '../../../providers/test-smells/repositories/test-smells-fetch-repository';
import { TestSmellRepository } from '../../../providers/test-smells/repositories/test-smells-repository';
import type {
  TestSmellFileAnalysis,
  TestSmellTimestampedStore,
} from '../../../providers/test-smells/types';
import { TestSmellsService } from './test-smells-service';

export interface TestSmellsDependencies {
  repository: TestSmellRepository;
  fetchRepository: TestSmellFetchRepository;
  service: TestSmellsService;
}

export class TestSmellsFactory {
  static create(
    configuration: Configuration,
    logger: Logger,
    aromadrUrl?: string
  ): TestSmellsDependencies {
    const repository = this.createRepository(configuration, logger);
    const providers = TestSmellProviderFactory.create(configuration, logger, aromadrUrl);
    const fetchRepository = new TestSmellFetchRepository(providers, configuration, logger);

    return {
      repository,
      fetchRepository,
      service: new TestSmellsService(fetchRepository, repository),
    };
  }

  static createRepository(configuration: Configuration, logger: Logger): TestSmellRepository {
    const testSmellsRepository = RepositoryFactory.create<
      TestSmellTimestampedStore<TestSmellFileAnalysis[]>
    >(path.join(configuration.getTestSmellsPath(), 'test-smells.json'), logger, configuration);

    return new TestSmellRepository(testSmellsRepository);
  }

  static createService(
    configuration: Configuration,
    logger: Logger,
    aromadrUrl?: string
  ): TestSmellsService {
    return this.create(configuration, logger, aromadrUrl).service;
  }
}
