import type { Logger } from '@smmachine/utils';
import * as path from 'path';
import type { Repository } from './repository';
import type { EnvironmentConfiguration } from './configuration';
import { SqliteRepository } from './sqlite-repository';

export class RepositoryFactory {
  static create<Item>(
    filePath: string,
    logger: Logger,
    config: EnvironmentConfiguration
  ): Repository<Item> {
    return new SqliteRepository<Item>(
      RepositoryFactory.getSqliteDatabasePath(config),
      RepositoryFactory.getSqliteNamespace(filePath, config),
      logger
    );
  }

  static getSqliteDatabasePath(config: EnvironmentConfiguration): string {
    return path.join(RepositoryFactory.resolveBaseDirectory(config), 'smm.sqlite');
  }

  static getSqliteNamespace(filePath: string, config: EnvironmentConfiguration): string {
    const baseDirectory = RepositoryFactory.resolveBaseDirectory(config);
    const relativePath = path.relative(baseDirectory, filePath);

    return relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath)
      ? relativePath
      : filePath;
  }

  static getPipelineRunsRepositoryPath(config: EnvironmentConfiguration): string {
    return path.join(config.getPathFromGitProvider(), 'pipeline-runs');
  }

  static getPipelineJobsRepositoryPath(config: EnvironmentConfiguration): string {
    return path.join(config.getPathFromGitProvider(), 'pipeline-jobs');
  }

  static getPipelineRunsSqliteNamespace(config: EnvironmentConfiguration): string {
    return RepositoryFactory.getSqliteNamespace(
      RepositoryFactory.getPipelineRunsRepositoryPath(config),
      config
    );
  }

  static getPipelineJobsSqliteNamespace(config: EnvironmentConfiguration): string {
    return RepositoryFactory.getSqliteNamespace(
      RepositoryFactory.getPipelineJobsRepositoryPath(config),
      config
    );
  }

  public static resolveBaseDirectory(config: EnvironmentConfiguration): string {
    const asUnknownConfig = config as unknown as {
      getBaseDirectory?: () => string;
      getSonarqubePath?: () => string;
      getCodeMaatPath?: () => string;
      getJiraPath?: () => string;
      getIssuesPath?: () => string;
      getGitPath?: () => string;
      getPathFromGitProvider?: () => string;
      storeData?: string;
      gitProvider?: string;
      githubRepository?: string;
      issuesProvider?: string;
    };

    if (typeof asUnknownConfig.getBaseDirectory === 'function') {
      return asUnknownConfig.getBaseDirectory();
    }

    const providerPath = asUnknownConfig.getPathFromGitProvider?.();
    if (providerPath) {
      return path.dirname(providerPath);
    }

    const sonarqubePath = asUnknownConfig.getSonarqubePath?.();
    if (sonarqubePath) {
      return RepositoryFactory.resolveBaseFromDomainPath(sonarqubePath, 'sonarqube');
    }

    const codemaatPath = asUnknownConfig.getCodeMaatPath?.();
    if (codemaatPath) {
      return RepositoryFactory.resolveBaseFromDomainPath(codemaatPath, 'codemaat');
    }

    const issuesPath = asUnknownConfig.getIssuesPath?.();
    if (issuesPath) {
      const issuesProvider = asUnknownConfig.issuesProvider || 'jira';
      return RepositoryFactory.resolveBaseFromDomainPath(issuesPath, issuesProvider);
    }

    const jiraPath = asUnknownConfig.getJiraPath?.();
    if (jiraPath) {
      return RepositoryFactory.resolveBaseFromDomainPath(jiraPath, 'jira');
    }

    const gitPath = asUnknownConfig.getGitPath?.();
    if (gitPath) {
      return RepositoryFactory.resolveBaseFromDomainPath(gitPath, 'git');
    }

    if (asUnknownConfig.storeData) {
      const gitProvider = asUnknownConfig.gitProvider || 'github';
      const repoSlug = (asUnknownConfig.githubRepository || '').replace('/', '_');
      return path.join(asUnknownConfig.storeData, `${gitProvider}_${repoSlug}`);
    }

    throw new Error(
      'Unable to resolve SQLite base directory from configuration. Provide getBaseDirectory() or a path getter such as getSonarqubePath().'
    );
  }

  private static resolveBaseFromDomainPath(directoryPath: string, segment: string): string {
    const normalizedPath = path.normalize(directoryPath);
    return path.basename(normalizedPath) === segment
      ? path.dirname(normalizedPath)
      : normalizedPath;
  }
}
