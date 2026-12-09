import type { SonarqubeComponentMeasure } from '../../../index';
import type { EnvironmentConfiguration, Repository } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import type {
  CodeMetric,
  SonarqubeComponentTreeMeasure,
  TimestampedStore,
} from '../../../providers';
import { SonarqubeRepository } from '../../../providers/sonarqube/repositories/sonarqube-repository';
import type { Logger } from '@smmachine/utils';

export class SonarqubeFactory {
  static create(configuration: EnvironmentConfiguration, logger: Logger): SonarqubeRepository {
    const cacheDir = configuration.getSonarqubePath();
    const filePath = (name: string): string => `${cacheDir}/${name}`;

    const measuresRepository = this.createRepository<TimestampedStore<SonarqubeComponentMeasure>>(
      filePath('measures.json'),
      logger,
      configuration
    );
    const componentTreeRepository = this.createRepository<
      TimestampedStore<SonarqubeComponentTreeMeasure[]>
    >(filePath('component-tree.json'), logger, configuration);
    const historicalMeasuresRepository = this.createRepository<TimestampedStore<CodeMetric[]>>(
      filePath('historical-measures.json'),
      logger,
      configuration
    );

    return new SonarqubeRepository(
      measuresRepository,
      componentTreeRepository,
      historicalMeasuresRepository
    );
  }

  private static createRepository<Item>(
    filePath: string,
    logger: Logger,
    configuration: EnvironmentConfiguration
  ): Repository<Item> {
    return RepositoryFactory.create<Item>(filePath, logger, configuration);
  }
}
