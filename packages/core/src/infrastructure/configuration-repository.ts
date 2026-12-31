import * as fs from 'fs';
import * as path from 'path';
import type { Logger } from '@smmachine/utils';
import type {
  ConfigurableDeploymentFrequencyTarget,
  ConfigurableTestTarget,
  Configuration,
  SmmConfigFile,
  SmmProjectConfig,
  JsonObject,
  JsonValue,
} from './configuration';
import { EnvironmentConfiguration, isTestTargetKind, TEST_TARGET_KINDS } from './configuration';
import { resolveStoreDataAt } from './user-settings';

export interface ConfigurationRepository {
  getActiveConfiguration(): EnvironmentConfiguration;

  fromProjectConfig(projectConfig: SmmProjectConfig): EnvironmentConfiguration;

  getAllProjects(): SmmProjectConfig[];

  getAllProjectNames(): string[];

  getProjectByRepository(repository: string): SmmProjectConfig | undefined;

  getProjectByName(name: string): SmmProjectConfig | undefined;

  getProjectByIndex(index: number): SmmProjectConfig | undefined;

  getDefaultGithubToken(): string | undefined;

  save(): void;
}

const PROJECT_STRING_FIELDS: string[] = [
  'git_provider',
  'github_token',
  'gitlab_token',
  'gitlab_url',
  'github_repository',
  'git_repository_location',
  'main_branch',
  'log_level',
  'jira_url',
  'jira_email',
  'jira_token',
  'jira_project',
  'jira_story_points_field',
  'github_story_points_field',
  'issues_provider',
  'sonar_url',
  'sonar_token',
  'sonar_project',
  'sonar_local_runner_token',
  'aromadr_url',
  'timezone',
];

const VALID_LOG_LEVELS: string[] = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL'];
const VALID_ISSUES_PROVIDERS: string[] = ['jira', 'github', 'jira-csv'];

export class FileConfigurationRepository implements ConfigurationRepository {
  private configuration: EnvironmentConfiguration;
  private projects: SmmProjectConfig[];
  private rawConfig: SmmConfigFile;
  private activeProjectIndex: number;
  private configPath: string;
  private env: Record<string, string | undefined>;
  private storeDataAt: string;

  constructor(
    env: Record<string, string | undefined> = process.env,
    projectName: string | undefined,
    private logger: Logger
  ) {
    const envObj = env === process.env ? { ...env } : env;
    this.env = envObj;

    const storeDataAt = resolveStoreDataAt(envObj);
    if (!storeDataAt) {
      throw new Error('SMM_STORE_DATA_AT is required to load configuration.');
    }
    this.storeDataAt = storeDataAt;

    this.configPath = path.resolve(`${storeDataAt}/smm_config.json`);
    this.rawConfig = this.loadRawConfig();
    this.projects = this.extractProjects();

    if (Array.isArray(this.rawConfig.projects) && this.projects.length === 0) {
      throw new Error('smm_config.json has empty projects array.');
    }

    this.activeProjectIndex =
      this.projects.length > 0 ? this.resolveActiveProjectIndex(projectName) : 0;

    if (this.projects.length > 0) {
      this.configuration = this.fromProjectConfig(this.projects[this.activeProjectIndex]);
    } else {
      this.configuration = this.fromRootConfig(this.rawConfig, projectName);
    }
  }

  getActiveConfiguration(): EnvironmentConfiguration {
    return this.configuration;
  }

  fromProjectConfig(projectConfig: SmmProjectConfig): EnvironmentConfiguration {
    return this.buildConfiguration(projectConfig);
  }

  private fromRootConfig(configData: JsonObject, projectName?: string): EnvironmentConfiguration {
    return this.buildConfiguration(configData, projectName);
  }

  private buildConfiguration(
    configData: JsonObject,
    projectName?: string
  ): EnvironmentConfiguration {
    const config = new EnvironmentConfiguration();
    const repository = this.getString(configData, 'github_repository') || projectName;

    config.gitProvider = this.resolveProjectSetting(
      configData,
      'git_provider',
      repository,
      'GIT_PROVIDER'
    );
    config.githubRepository = repository;
    config.githubToken = this.resolveGithubToken(configData, repository);
    config.gitlabToken = this.resolveProjectSetting(
      configData,
      'gitlab_token',
      repository,
      'GITLAB_TOKEN'
    );
    config.gitlabUrl = this.resolveProjectSetting(
      configData,
      'gitlab_url',
      repository,
      'GITLAB_URL'
    );
    config.storeData = this.storeDataAt;
    config.gitRepositoryLocation =
      this.resolveProjectSetting(
        configData,
        'git_repository_location',
        repository,
        'GIT_REPOSITORY_PATH',
        ''
      ) || '';
    config.deploymentFrequencyTargets = this.normalizeDeploymentFrequencyTargets(configData);
    config.testTargets = this.normalizeTestTargets(configData);
    config.mainBranch = this.getString(configData, 'main_branch');
    config.loggingLevel = this.resolveLogLevel(configData, repository);

    config.jiraUrl = this.resolveProjectSetting(configData, 'jira_url', repository, 'JIRA_URL');
    config.jiraEmail = this.resolveProjectSetting(
      configData,
      'jira_email',
      repository,
      'JIRA_EMAIL'
    );
    config.jiraToken = this.resolveProjectSetting(
      configData,
      'jira_token',
      repository,
      'JIRA_TOKEN'
    );
    config.jiraProject = this.resolveProjectSetting(
      configData,
      'jira_project',
      repository,
      'JIRA_PROJECT'
    );
    config.jiraStoryPointsField = this.resolveProjectSetting(
      configData,
      'jira_story_points_field',
      repository,
      'JIRA_STORY_POINTS_FIELD'
    );
    config.githubStoryPointsField = this.resolveProjectSetting(
      configData,
      'github_story_points_field',
      repository,
      'GITHUB_STORY_POINTS_FIELD'
    );
    config.issuesProvider = this.resolveIssuesProvider(configData, repository);

    config.sonarUrl = this.resolveProjectSetting(configData, 'sonar_url', repository, 'SONAR_URL');
    config.sonarToken = this.resolveProjectSetting(
      configData,
      'sonar_token',
      repository,
      'SONAR_TOKEN'
    );
    config.sonarProject = this.resolveProjectSetting(
      configData,
      'sonar_project',
      repository,
      'SONAR_PROJECT'
    );
    config.sonarLocalRunnerToken = this.getString(configData, 'sonar_local_runner_token');
    config.aromadrUrl = this.resolveProjectSetting(
      configData,
      'aromadr_url',
      repository,
      'AROMADR_URL',
      'http://localhost:3000'
    );
    config.storeLogs = this.resolveStoreLogs(configData, repository);
    config.timezone = this.resolveProjectSetting(
      configData,
      'timezone',
      repository,
      'SMM_TIMEZONE',
      'UTC'
    );
    config.restCacheTtlSeconds = this.resolveRestCacheTtlSeconds(configData, repository);
    config.validate();

    return config;
  }

  private resolveProjectSetting(
    configData: JsonObject,
    configKey: string,
    repository: string | undefined,
    envSuffix: string,
    fallback?: string
  ): string | undefined {
    return (
      this.getString(configData, configKey) || this.getProjectEnv(repository, envSuffix) || fallback
    );
  }

  private resolveGithubToken(
    configData: JsonObject,
    repository: string | undefined
  ): string | undefined {
    return (
      this.getProjectEnv(repository, 'GITHUB_TOKEN') ||
      this.getString(configData, 'github_token') ||
      this.getDefaultGithubToken()
    );
  }

  private resolveLogLevel(
    configData: JsonObject,
    repository: string | undefined
  ): Configuration['loggingLevel'] {
    const logLevel =
      this.getProjectEnv(repository, 'LOGGING_LEVEL') ||
      this.getString(configData, 'log_level') ||
      'CRITICAL';
    if (!VALID_LOG_LEVELS.includes(logLevel)) {
      this.logger?.warn(
        `Invalid log level "${logLevel}". Valid values: ${VALID_LOG_LEVELS.join(', ')}. Falling back to CRITICAL.`
      );
      return 'CRITICAL';
    }
    return this.toLogLevel(logLevel);
  }

  private toLogLevel(logLevel: string): Configuration['loggingLevel'] {
    if (logLevel === 'DEBUG') return 'DEBUG';
    if (logLevel === 'INFO') return 'INFO';
    if (logLevel === 'WARN') return 'WARN';
    if (logLevel === 'ERROR') return 'ERROR';
    return 'CRITICAL';
  }

  private resolveIssuesProvider(
    configData: JsonObject,
    repository: string | undefined
  ): Configuration['issuesProvider'] {
    const issuesProvider =
      this.getString(configData, 'issues_provider') ||
      this.getProjectEnv(repository, 'ISSUES_PROVIDER');
    const normalized = issuesProvider?.toLowerCase();
    if (normalized && !VALID_ISSUES_PROVIDERS.includes(normalized)) {
      this.logger?.warn(
        `Invalid issues_provider "${issuesProvider}". Valid values: jira, github, jira-csv. Falling back to jira.`
      );
    }
    if (normalized === 'github') return 'github';
    if (normalized === 'jira-csv') return 'jira-csv';
    if (normalized === 'jira') return 'jira';
    return undefined;
  }

  getAllProjects(): SmmProjectConfig[] {
    return this.projects;
  }

  getAllProjectNames(): string[] {
    return this.projects.map((p) => p.github_repository || '').filter(Boolean);
  }

  getProjectByRepository(repository: string): SmmProjectConfig | undefined {
    return this.projects.find((p) => p.github_repository === repository);
  }

  getProjectByName(name: string): SmmProjectConfig | undefined {
    return this.getProjectByRepository(name);
  }

  getProjectByIndex(index: number): SmmProjectConfig | undefined {
    if (index < 0 || index >= this.projects.length) {
      return undefined;
    }
    return this.projects[index];
  }

  getDefaultGithubToken(): string | undefined {
    return typeof this.rawConfig.github_token === 'string'
      ? this.rawConfig.github_token
      : undefined;
  }

  private getProjectEnv(repository: string | undefined, envName: string): string | undefined {
    const normalizedRepository = this.normalizeRepositoryForEnv(repository);
    return normalizedRepository ? this.env[`${normalizedRepository}_${envName}`] : undefined;
  }

  private getProjectBooleanEnv(
    repository: string | undefined,
    envName: string
  ): boolean | undefined {
    const value = this.getProjectEnv(repository, envName)?.trim().toLowerCase();
    if (value === 'true') {
      return true;
    }
    if (value === 'false') {
      return false;
    }
    return undefined;
  }

  private normalizeRepositoryForEnv(repository: string | undefined): string | undefined {
    const normalizedRepository = repository
      ?.trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toUpperCase();

    return normalizedRepository || undefined;
  }

  save(): void {
    const rawConfig = this.loadRawConfig();

    const projectUpdate: Partial<SmmProjectConfig> = {
      sonar_local_runner_token: this.configuration.sonarLocalRunnerToken,
    };

    if (Array.isArray(rawConfig.projects) && rawConfig.projects[this.activeProjectIndex]) {
      Object.assign(rawConfig.projects[this.activeProjectIndex], projectUpdate);
    }

    fs.writeFileSync(this.configPath, JSON.stringify(rawConfig, null, 2), 'utf-8');
    this.rawConfig = rawConfig;
    this.projects = this.extractProjects();
    this.logger?.debug(`Configuration saved to file: ${this.configPath}`);
  }

  private loadRawConfig(): SmmConfigFile {
    if (!fs.existsSync(this.configPath)) {
      return {};
    }

    const fileContent = fs.readFileSync(this.configPath, 'utf-8');

    let parsed: unknown;
    try {
      parsed = JSON.parse(fileContent);
    } catch {
      throw new Error(`smm_config.json at ${this.configPath} is not valid JSON.`);
    }

    this.validateConfig(parsed, this.configPath);

    return parsed as SmmConfigFile;
  }

  private validateConfig(data: unknown, configPath: string): void {
    if (data === null || data === undefined || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(
        `smm_config.json at ${configPath} must be a JSON object, got ${Array.isArray(data) ? 'array' : typeof data}.`
      );
    }

    const obj = data as JsonObject;

    if ('projects' in obj) {
      if (!Array.isArray(obj.projects)) {
        throw new Error(
          `smm_config.json at ${configPath}: "projects" must be an array, got ${typeof obj.projects}.`
        );
      }

      for (let i = 0; i < obj.projects.length; i++) {
        const project = obj.projects[i];
        this.validateProject(project, i, configPath);
      }
    }
  }

  private validateProject(project: unknown, index: number, configPath: string): void {
    const obj = this.requireProjectObject(project, index, configPath);
    this.validateStringFields(obj, index, configPath);
    this.validateBooleanField(obj, 'store_logs', index, configPath);
    this.validateRestCacheTtlSeconds(obj, index, configPath);
    this.validateTargetList(obj, 'deployment_frequency_targets', index, configPath);
    this.validateTargetList(obj, 'test_targets', index, configPath);
  }

  private requireProjectObject(project: unknown, index: number, configPath: string): JsonObject {
    if (
      project === null ||
      project === undefined ||
      typeof project !== 'object' ||
      Array.isArray(project)
    ) {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}] must be a JSON object, got ${Array.isArray(project) ? 'array' : typeof project}.`
      );
    }

    return project as JsonObject;
  }

  private validateStringFields(obj: JsonObject, index: number, configPath: string): void {
    for (const field of PROJECT_STRING_FIELDS) {
      const value = obj[field];
      if (field in obj && value !== undefined && value !== null && typeof value !== 'string') {
        throw new Error(
          `smm_config.json at ${configPath}: projects[${index}].${field} must be a string, got ${typeof value}.`
        );
      }
    }
  }

  private validateBooleanField(
    obj: JsonObject,
    field: string,
    index: number,
    configPath: string
  ): void {
    const value = obj[field];
    if (field in obj && value !== undefined && typeof value !== 'boolean') {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].${field} must be a boolean, got ${typeof value}.`
      );
    }
  }

  private validateRestCacheTtlSeconds(obj: JsonObject, index: number, configPath: string): void {
    const value = obj.rest_cache_ttl_seconds;
    if (value === undefined) {
      return;
    }
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].rest_cache_ttl_seconds must be a non-negative integer, got ${typeof value === 'number' ? value : typeof value}.`
      );
    }
  }

  private validateTargetList(
    obj: JsonObject,
    field: 'deployment_frequency_targets' | 'test_targets',
    index: number,
    configPath: string
  ): void {
    const value = obj[field];
    if (value === undefined) {
      return;
    }
    if (!Array.isArray(value)) {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].${field} must be an array, got ${typeof value}.`
      );
    }

    for (let targetIndex = 0; targetIndex < value.length; targetIndex++) {
      this.validateTargetEntry(value[targetIndex], field, targetIndex, index, configPath);
    }
  }

  private validateTargetEntry(
    target: unknown,
    field: 'deployment_frequency_targets' | 'test_targets',
    targetIndex: number,
    index: number,
    configPath: string
  ): void {
    if (
      target === null ||
      target === undefined ||
      typeof target !== 'object' ||
      Array.isArray(target)
    ) {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].${field}[${targetIndex}] must be an object, got ${Array.isArray(target) ? 'array' : typeof target}.`
      );
    }

    const targetObj = target as JsonObject;
    if (typeof targetObj.pipeline !== 'string') {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].${field}[${targetIndex}].pipeline must be a string.`
      );
    }
    if (typeof targetObj.job !== 'string') {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].${field}[${targetIndex}].job must be a string.`
      );
    }
    if (field === 'test_targets' && targetObj.kind !== undefined) {
      this.validateTestTargetKind(targetObj.kind, targetIndex, index, configPath);
    }
  }

  private validateTestTargetKind(
    kind: unknown,
    targetIndex: number,
    index: number,
    configPath: string
  ): void {
    if (typeof kind !== 'string') {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].test_targets[${targetIndex}].kind must be a string.`
      );
    }
    if (!isTestTargetKind(kind.trim())) {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].test_targets[${targetIndex}].kind must be one of: ${TEST_TARGET_KINDS.join(', ')}.`
      );
    }
  }

  private extractProjects(): SmmProjectConfig[] {
    if (Array.isArray(this.rawConfig.projects)) {
      return this.rawConfig.projects;
    }

    return [];
  }

  private resolveActiveProjectIndex(projectName?: string): number {
    if (!projectName) {
      return 0;
    }
    const found = this.projects.findIndex((p) => p.github_repository === projectName);
    if (found === -1) {
      throw new Error(
        `Project "${projectName}" not found. Available: ${this.projects.map((p) => p.github_repository || '(unnamed)').join(', ')}`
      );
    }
    return found;
  }

  private normalizeDeploymentFrequencyTargets(
    configData: JsonObject
  ): ConfigurableDeploymentFrequencyTarget[] | undefined {
    return this.normalizeTargetList(configData.deployment_frequency_targets);
  }

  private normalizeTestTargets(configData: JsonObject): ConfigurableTestTarget[] | undefined {
    const value = configData.test_targets;

    if (!Array.isArray(value)) {
      return undefined;
    }

    const targets = value
      .map((entry): ConfigurableTestTarget | null => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          return null;
        }

        const pipeline = typeof entry.pipeline === 'string' ? entry.pipeline.trim() : '';
        const job = typeof entry.job === 'string' ? entry.job.trim() : '';
        const rawKind = typeof entry.kind === 'string' ? entry.kind.trim() : '';
        const kind = isTestTargetKind(rawKind) ? rawKind : undefined;

        if (!pipeline || !job) {
          return null;
        }

        return kind ? { pipeline, job, kind } : { pipeline, job };
      })
      .filter((target): target is ConfigurableTestTarget => target !== null);

    return targets.length > 0 ? targets : undefined;
  }

  private normalizeTargetList(
    value: JsonValue | undefined
  ): Array<{ pipeline: string; job: string }> | undefined {
    if (!Array.isArray(value)) {
      return undefined;
    }

    const targets = value
      .map((entry): { pipeline: string; job: string } | null => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
          return null;
        }

        const pipeline = typeof entry.pipeline === 'string' ? entry.pipeline.trim() : '';
        const job = typeof entry.job === 'string' ? entry.job.trim() : '';

        return pipeline && job ? { pipeline, job } : null;
      })
      .filter((target): target is { pipeline: string; job: string } => target !== null);

    return targets.length > 0 ? targets : undefined;
  }

  private getString(configData: JsonObject | undefined, key: string): string | undefined {
    const value = configData?.[key];
    return typeof value === 'string' ? value : undefined;
  }

  private resolveRestCacheTtlSeconds(
    configData: JsonObject,
    repository: string | undefined
  ): number | undefined {
    const envValue = this.getProjectEnv(repository, 'REST_CACHE_TTL_SECONDS');
    if (envValue !== undefined && envValue.trim() !== '') {
      const parsed = Number(envValue.trim());
      if (Number.isInteger(parsed) && parsed >= 0) {
        return parsed;
      }
      this.logger?.warn(
        `Invalid REST_CACHE_TTL_SECONDS "${envValue}". Expected a non-negative integer.`
      );
    }

    const configValue = configData.rest_cache_ttl_seconds;
    return typeof configValue === 'number' ? configValue : undefined;
  }

  private resolveStoreLogs(
    configData: JsonObject,
    repository: string | undefined
  ): boolean | undefined {
    if (typeof configData.store_logs === 'boolean') {
      return configData.store_logs;
    }

    if (typeof configData.STORE_LOGS === 'boolean') {
      return configData.STORE_LOGS;
    }

    return this.getProjectBooleanEnv(repository, 'STORE_LOGS');
  }
}
