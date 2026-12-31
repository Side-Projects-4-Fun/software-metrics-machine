import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { EnvironmentConfiguration } from '@smmachine/core';
import { ConfigurationResponse } from '../dtos';

@ApiTags('Configuration')
@Controller()
export class ConfigurationController {
  constructor(private readonly config: EnvironmentConfiguration) {}

  @Get('/configuration')
  configuration(): ConfigurationResponse {
    return {
      result: {
        git_provider: this.config.gitProvider,
        github_repository: this.config.githubRepository,
        gitlab_url: this.config.gitlabUrl,
        git_repository_location: this.config.gitRepositoryLocation,
        store_data: this.config.storeData,
        deployment_frequency_targets: this.config.getDeploymentFrequencyTargets(),
        main_branch: this.config.mainBranch,
        dashboard_start_date: this.config.dashboardStartDate || null,
        dashboard_end_date: this.config.dashboardEndDate || null,
        logging_level: this.config.loggingLevel,
        jira_url: this.config.jiraUrl || null,
        jira_email: this.config.jiraEmail || null,
        jira_token: this.config.jiraToken || null,
        jira_project: this.config.jiraProject || null,
        sonar_url: this.config.sonarUrl || null,
        sonar_project: this.config.sonarProject || null,
        rest_cache_ttl_seconds: this.config.getRestCacheTtlSeconds(),
      },
    };
  }
}
