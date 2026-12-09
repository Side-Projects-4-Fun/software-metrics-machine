import type { EnvironmentConfiguration } from '../../../infrastructure';
import type { Logger } from '@smmachine/utils';
import type { CodeMetricsRepository } from './repositories/codemaat-metrics-repository';
import { CodeMaatMetricsSqliteRepository } from './infrastructure/codemaat-metrics-repository-sqlite';
import type { CodeMaatFetchRepository } from '../../../providers/codemaat/codemaat-fetch-repository';
import { CodemaatFetchSqliteRepository } from '../../../providers/codemaat/codemaat-fetch-repository-sqlite';

export class CodemaatFactory {
  static create(configuration: EnvironmentConfiguration, logger: Logger): CodeMetricsRepository {
    return CodemaatFactory.createReadRepository(configuration, logger);
  }

  static createWriteRepository(
    configuration: EnvironmentConfiguration,
    logger: Logger
  ): CodeMaatFetchRepository {
    return CodemaatFactory.createWriteRepositoryForStorage(configuration, logger);
  }

  static createReadRepository(
    configuration: EnvironmentConfiguration,
    logger: Logger
  ): CodeMetricsRepository {
    return new CodeMaatMetricsSqliteRepository(configuration, logger);
  }

  static createWriteRepositoryForStorage(
    configuration: EnvironmentConfiguration,
    logger: Logger
  ): CodeMaatFetchRepository {
    return new CodemaatFetchSqliteRepository(configuration, logger);
  }
}
