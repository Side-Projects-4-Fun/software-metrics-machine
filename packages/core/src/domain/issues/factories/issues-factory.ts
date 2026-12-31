import type { Logger } from '@smmachine/utils';
import type { EnvironmentConfiguration } from '../../../infrastructure';
import { TimeZoneProvider } from '../../../infrastructure/timezone-provider';
import type { IssueProvider } from '../../../domain-types';
import type { IssuesClient } from '../../../providers/issues-client';
import { IssuesFetchRepository } from '../../../providers/issues-fetch-repository';
import { JiraIssuesClient } from '../../../providers/jira/jira-client';
import { JiraCsvIssuesClient } from '../../../providers/jira/jira-csv-client';
import { GitHubIssuesClient } from '../../../providers/github/github-issues-client';
import { GitHubRateLimitManager } from '../../../providers/github/github-rate-limit-manager';
import { CachedIssuesRepository } from '../issues-repository';

export interface IssuesDependencies {
  issuesRepository: CachedIssuesRepository;
  provider: IssueProvider;
}

export class IssuesFactory {
  static create(
    config: EnvironmentConfiguration,
    logger: Logger,
    timeZoneProvider: TimeZoneProvider
  ): IssuesDependencies {
    const provider = config.issuesProvider || 'jira';
    const issuesRepository = new CachedIssuesRepository(
      provider,
      config.getIssuesPath(),
      logger,
      timeZoneProvider,
      config
    );

    return { issuesRepository, provider };
  }

  static createFetchRepository(
    config: EnvironmentConfiguration,
    logger: Logger,
    timeZoneProvider: TimeZoneProvider = new TimeZoneProvider(config.timezone || 'UTC')
  ): IssuesFetchRepository {
    const client = IssuesFactory.createClient(config, logger);

    return new IssuesFetchRepository(
      client,
      config.getIssuesPath(),
      logger,
      timeZoneProvider,
      config
    );
  }

  static createClient(
    config: EnvironmentConfiguration,
    logger: Logger,
    timeZoneProvider: TimeZoneProvider = new TimeZoneProvider(config.timezone || 'UTC')
  ): IssuesClient {
    const provider = config.issuesProvider || 'jira';

    if (provider === 'github') {
      const repository = config.githubRepository;
      const [owner, repo] = (repository || '').split('/');

      if (!owner || !repo) {
        throw new Error(
          'GitHub issues provider requires github_repository in owner/repo format. Check smm_config.json.'
        );
      }

      if (!config.githubToken) {
        throw new Error(
          'GitHub issues provider requires github_token. Check smm_config.json or the project environment variables.'
        );
      }

      return new GitHubIssuesClient(
        config.githubToken,
        owner,
        repo,
        new GitHubRateLimitManager(logger),
        logger,
        config.getGithubStoryPointsField()
      );
    }

    if (provider === 'jira-csv') {
      return new JiraCsvIssuesClient(
        config.getJiraCsvPath(),
        logger,
        timeZoneProvider,
        config.jiraUrl
      );
    }

    return new JiraIssuesClient(
      config.jiraUrl || '',
      config.jiraEmail || '',
      config.jiraToken || '',
      config.jiraProject || '',
      logger,
      config.getJiraStoryPointsField()
    );
  }
}
