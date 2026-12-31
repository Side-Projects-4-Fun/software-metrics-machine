import type { EnvironmentConfiguration } from '../../../infrastructure';
import type { TimeZoneProvider } from '../../../infrastructure/timezone-provider';
import type { ReadChangeRequestsRepository } from '../repositories/change-requests-repository';
import { ChangeRequestsSqliteRepository } from '../repositories/change-requests-repository-sqlite';
import { ChangeRequestFiltersRepository } from '../repositories/change-request-filters-repository';
import type { Logger } from '@smmachine/utils';

export class ChangeRequestFactory {
  static create(
    config: EnvironmentConfiguration,
    logger: Logger,
    timeZoneProvider: TimeZoneProvider
  ): ReadChangeRequestsRepository {
    return new ChangeRequestsSqliteRepository(config, timeZoneProvider, logger);
  }

  static createFilters(
    config: EnvironmentConfiguration,
    logger: Logger
  ): ChangeRequestFiltersRepository {
    return new ChangeRequestFiltersRepository(config, logger);
  }
}
