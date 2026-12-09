import { GitCommitTraverser } from '../../../providers';
import type { Commit } from '../../../domain-types';
import type { EnvironmentConfiguration } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import { GitFetchRepository } from '../../../providers/git/git-fetch-repository';
import type { Logger } from '@smmachine/utils';

export class GitFactory {
  static create(configuration: EnvironmentConfiguration, logger: Logger): GitFetchRepository {
    const commitTraverser = new GitCommitTraverser(configuration.gitRepositoryLocation, logger);
    const commitsRepository = RepositoryFactory.create<Commit>(
      `${configuration.getGitPath()}/commits.json`,
      logger,
      configuration
    );
    return new GitFetchRepository(commitTraverser, commitsRepository, logger);
  }
}
