import * as path from 'path';

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];

export interface JsonObject {
  [key: string]: JsonValue | undefined;
}

export interface Configuration {
  gitProvider?: string;

  githubToken?: string;

  gitlabToken?: string;

  gitlabUrl?: string;

  githubRepository?: string;

  storeData: string;

  gitRepositoryLocation?: string;

  deploymentFrequencyTargets?: ConfigurableDeploymentFrequencyTarget[];

  testTargets?: ConfigurableTestTarget[];

  mainBranch?: string;

  loggingLevel: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';

  jiraUrl?: string;

  jiraEmail?: string;

  jiraToken?: string;

  jiraProject?: string;

  jiraStoryPointsField?: string;

  githubStoryPointsField?: string;

  issuesProvider?: 'jira' | 'github' | 'jira-csv';

  sonarUrl?: string;

  sonarToken?: string;

  sonarProject?: string;

  sonarLocalRunnerToken?: string;

  aromadrUrl?: string;

  storeLogs?: boolean;

  timezone?: string;

  restCacheTtlSeconds?: number;
}

export const DEFAULT_REST_CACHE_TTL_SECONDS = 43200;

export const DEFAULT_JIRA_STORY_POINTS_FIELD = 'customfield_10016';

export const DEFAULT_GITHUB_STORY_POINTS_FIELD = 'Effort';

export interface ConfigurableDeploymentFrequencyTarget extends JsonObject {
  pipeline: string;
  job: string;
}

export const TEST_TARGET_KINDS = [
  'unit',
  'integration',
  'e2e',
  'acceptance',
  'functional',
  'component',
  'contract',
  'regression',
  'smoke',
  'performance',
  'accessibility',
] as const;

export type TestTargetKind = (typeof TEST_TARGET_KINDS)[number];

export function isTestTargetKind(value: string): value is TestTargetKind {
  return (TEST_TARGET_KINDS as readonly string[]).includes(value);
}

export interface ConfigurableTestTarget extends JsonObject {
  pipeline: string;
  job: string;
  kind?: TestTargetKind;
}

export interface SmmProjectConfig extends JsonObject {
  git_provider?: string;
  github_token?: string;
  gitlab_token?: string;
  gitlab_url?: string;
  github_repository?: string;
  git_repository_location?: string;
  deployment_frequency_targets?: ConfigurableDeploymentFrequencyTarget[];
  test_targets?: ConfigurableTestTarget[];
  main_branch?: string;
  log_level?: string;
  jira_url?: string;
  jira_email?: string;
  jira_token?: string;
  jira_project?: string;
  jira_story_points_field?: string;
  github_story_points_field?: string;
  issues_provider?: string;
  sonar_url?: string;
  sonar_token?: string;
  sonar_project?: string;
  sonar_local_runner_token?: string;
  aromadr_url?: string;
  store_logs?: boolean;
  timezone?: string;
  rest_cache_ttl_seconds?: number;
}

export interface SmmConfigFile extends JsonObject {
  github_token?: string;
  projects?: SmmProjectConfig[];
}

export class EnvironmentConfiguration implements Configuration {
  gitProvider?: string;
  githubToken?: string;
  gitlabToken?: string;
  gitlabUrl?: string;
  githubRepository?: string;
  storeData = '';
  gitRepositoryLocation = '';
  deploymentFrequencyTargets?: ConfigurableDeploymentFrequencyTarget[];
  testTargets?: ConfigurableTestTarget[];
  mainBranch?: string;
  loggingLevel: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL' = 'CRITICAL';
  jiraUrl?: string;
  jiraEmail?: string;
  jiraToken?: string;
  jiraProject?: string;
  jiraStoryPointsField?: string;
  githubStoryPointsField?: string;
  issuesProvider?: 'jira' | 'github' | 'jira-csv';
  sonarUrl?: string;
  sonarToken?: string;
  sonarProject?: string;
  sonarLocalRunnerToken?: string;
  aromadrUrl?: string;
  storeLogs?: boolean;
  timezone?: string;
  restCacheTtlSeconds?: number;

  constructor(values: Partial<Configuration> = {}) {
    Object.assign(this, values);
  }

  getJiraStoryPointsField(): string {
    return this.jiraStoryPointsField?.trim() || DEFAULT_JIRA_STORY_POINTS_FIELD;
  }

  getGithubStoryPointsField(): string {
    return this.githubStoryPointsField?.trim() || DEFAULT_GITHUB_STORY_POINTS_FIELD;
  }

  getRestCacheTtlSeconds(): number {
    if (
      this.restCacheTtlSeconds === undefined ||
      !Number.isFinite(this.restCacheTtlSeconds) ||
      this.restCacheTtlSeconds <= 0
    ) {
      return 0;
    }

    return Math.floor(this.restCacheTtlSeconds);
  }

  validate(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!this.gitRepositoryLocation) {
      errors.push('GIT_REPOSITORY_LOCATION is required');
    }

    if (this.gitProvider && ['github', 'gitlab'].includes(this.gitProvider.toLowerCase())) {
      if (!this.githubRepository) {
        errors.push('GITHUB_REPOSITORY is required (format: owner/repo)');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  getBaseDirectory(): string {
    if (!this.storeData) {
      throw new Error('STORE_DATA_AT is not set');
    }

    const baseDir = this.storeData;
    const gitProvider = this.gitProvider || 'github';
    const repoSlug = (this.githubRepository || '').replace('/', '_');
    return path.join(baseDir, `${gitProvider}_${repoSlug}`);
  }

  getLogPath(): string {
    return path.join(this.getBaseDirectory(), 'smm.log');
  }

  getDeploymentFrequencyTargets(): ConfigurableDeploymentFrequencyTarget[] {
    return this.deploymentFrequencyTargets || [];
  }

  getTestTargets(): ConfigurableTestTarget[] {
    return this.testTargets || [];
  }

  getCodeMaatPath(): string {
    return path.join(this.getBaseDirectory(), 'codemaat');
  }

  getSonarqubePath(): string {
    return path.join(this.getBaseDirectory(), 'sonarqube');
  }

  getTestSmellsPath(): string {
    return path.join(this.getBaseDirectory(), 'test-smells');
  }

  getJiraPath(): string {
    return path.join(this.getBaseDirectory(), 'jira');
  }

  getIssuesPath(): string {
    return path.join(this.getBaseDirectory(), this.issuesProvider || 'jira');
  }

  getJiraCsvPath(): string {
    return path.join(this.getBaseDirectory(), 'Jira.csv');
  }

  getPathFromGitProvider(): string {
    const gitProvider = this.gitProvider || 'github';
    return path.join(this.getBaseDirectory(), gitProvider);
  }

  getGitPath(): string {
    return path.join(this.getBaseDirectory(), 'git');
  }

  getArchitecturePath(): string {
    return path.join(this.getBaseDirectory(), 'architecture');
  }
}
