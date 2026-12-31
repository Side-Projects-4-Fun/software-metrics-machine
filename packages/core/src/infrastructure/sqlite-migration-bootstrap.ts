import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '@smmachine/utils';
import { FileConfigurationRepository } from './configuration-repository';
import { RepositoryFactory } from './repository-factory';
import { openSqliteConnection } from './sqlite-connection';
import { resolveStoreDataAt } from './user-settings';

export function migrateConfiguredSqliteDatabases(
  env: Record<string, string | undefined> = process.env,
  logger: Logger = new Logger('SqliteMigrationBootstrap')
): string[] {
  if (!resolveStoreDataAt(env)) {
    return [];
  }

  let configurationRepository: FileConfigurationRepository;
  try {
    configurationRepository = new FileConfigurationRepository(env, undefined, logger);
  } catch (error) {
    logger.warn('Skipping SQLite migration bootstrap: configuration could not be loaded', error);
    return [];
  }

  const projectConfigs = configurationRepository.getAllProjects();
  const configurations =
    projectConfigs.length > 0
      ? projectConfigs.map((project) => configurationRepository.fromProjectConfig(project))
      : [configurationRepository.getActiveConfiguration()];

  const migratedPaths: string[] = [];
  const seenPaths = new Set<string>();

  for (const configuration of configurations) {
    const databasePath = RepositoryFactory.getSqliteDatabasePath(configuration);
    if (seenPaths.has(databasePath)) {
      continue;
    }
    seenPaths.add(databasePath);

    try {
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
      const db = openSqliteConnection(databasePath);
      db.close();
      migratedPaths.push(databasePath);
    } catch (error) {
      logger.error(`SQLite migration bootstrap failed for ${databasePath}`, error);
    }
  }

  return migratedPaths;
}
