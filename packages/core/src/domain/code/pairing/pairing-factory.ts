import { PairingService } from './pairing-service';
import { PairingCommitsSqliteRepository } from './pairing-commits-repository-sqlite';
import type { EnvironmentConfiguration, TimeZoneProvider } from '../../../infrastructure';
import type { Logger } from '@smmachine/utils';

export class PairingFactory {
  static create(
    configuration: EnvironmentConfiguration,
    logger: Logger,
    timeZoneProvider: TimeZoneProvider
  ): PairingService {
    const commitsRepository = new PairingCommitsSqliteRepository(configuration);

    return new PairingService(commitsRepository, timeZoneProvider, logger);
  }
}
