import type { Logger } from '@smmachine/utils';
import type { Commit, Issue } from '../../../domain-types';
import type { EnvironmentConfiguration } from '../../../infrastructure';
import { RepositoryFactory } from '../../../infrastructure';
import { CommitTicketLinkageService } from './commit-ticket-linkage-service';

export class CommitTicketLinkageFactory {
  static create(
    configuration: EnvironmentConfiguration,
    logger: Logger
  ): CommitTicketLinkageService {
    const commitsRepository = RepositoryFactory.create<Commit>(
      `${configuration.getGitPath()}/commits.json`,
      logger,
      configuration
    );
    const issuesRepository = RepositoryFactory.create<Issue>(
      `${configuration.getIssuesPath()}/issues.json`,
      logger,
      configuration
    );

    return new CommitTicketLinkageService(
      commitsRepository,
      issuesRepository,
      configuration.issuesProvider || 'jira'
    );
  }
}
