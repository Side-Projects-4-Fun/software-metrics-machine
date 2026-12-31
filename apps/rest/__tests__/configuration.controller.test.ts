import { describe, expect, it } from 'vitest';
import { EnvironmentConfiguration } from '@smmachine/core';
import { ConfigurationController } from '../src/controllers/configuration.controller';

describe('ConfigurationController', () => {
  function createController(configOverrides: Record<string, unknown> = {}) {
    const config = new EnvironmentConfiguration({
      gitProvider: 'github',
      githubRepository: 'org/repo',
      gitRepositoryLocation: '/tmp/repo',
      storeData: 'json',
      mainBranch: 'main',
      loggingLevel: 'INFO',
      jiraUrl: 'https://jira.example.com',
      jiraEmail: 'user@example.com',
      jiraToken: 'token-123',
      jiraProject: 'PROJ',
      jiraStoryPointsField: 'customfield_10026',
      githubStoryPointsField: 'Story Points',
      sonarUrl: 'https://sonar.example.com',
      sonarProject: 'sonar-proj',
      deploymentFrequencyTargets: [{ pipeline: 'ci.yml', job: 'deploy' }],
    });
    Object.assign(config, { loggingLevel: 'info' }, configOverrides);
    const controller = new ConfigurationController(config);

    return { controller, config };
  }

  it('maps all configuration fields through directly when populated', () => {
    const { controller } = createController();

    const result = controller.configuration();

    expect(result).toEqual({
      result: {
        git_provider: 'github',
        github_repository: 'org/repo',
        git_repository_location: '/tmp/repo',
        store_data: 'json',
        deployment_frequency_targets: [{ pipeline: 'ci.yml', job: 'deploy' }],
        main_branch: 'main',
        logging_level: 'info',
        jira_url: 'https://jira.example.com',
        jira_email: 'user@example.com',
        jira_token: 'token-123',
        jira_project: 'PROJ',
        jira_story_points_field: 'customfield_10026',
        github_story_points_field: 'Story Points',
        sonar_url: 'https://sonar.example.com',
        sonar_project: 'sonar-proj',
        rest_cache_ttl_seconds: 0,
      },
    });
  });

  it('exposes the resolved REST response cache TTL', () => {
    const { controller } = createController({ restCacheTtlSeconds: 43200 });

    const result = controller.configuration();

    expect(result.result.rest_cache_ttl_seconds).toBe(43200);
  });

  it('exposes the default Jira story points field when unset', () => {
    const { controller } = createController({ jiraStoryPointsField: undefined });

    const result = controller.configuration();

    expect(result.result.jira_story_points_field).toBe('customfield_10016');
  });

  it('exposes the default GitHub story points field when unset', () => {
    const { controller } = createController({ githubStoryPointsField: undefined });

    const result = controller.configuration();

    expect(result.result.github_story_points_field).toBe('Effort');
  });

  it('falls back to null for optional fields left undefined', () => {
    const { controller } = createController({
      jiraUrl: undefined,
      jiraEmail: undefined,
      jiraToken: undefined,
      jiraProject: undefined,
      sonarUrl: undefined,
      sonarProject: undefined,
    });

    const result = controller.configuration();

    expect(result.result.jira_url).toBeNull();
    expect(result.result.jira_email).toBeNull();
    expect(result.result.jira_token).toBeNull();
    expect(result.result.jira_project).toBeNull();
    expect(result.result.sonar_url).toBeNull();
    expect(result.result.sonar_project).toBeNull();
  });
});
