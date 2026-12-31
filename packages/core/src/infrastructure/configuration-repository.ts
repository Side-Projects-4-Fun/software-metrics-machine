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

    config.gitProvider =
      this.getString(configData, 'git_provider') || this.getProjectEnv(repository, 'GIT_PROVIDER');
    config.githubRepository = repository;
    config.githubToken =
      this.getProjectEnv(config.githubRepository, 'GITHUB_TOKEN') ||
      this.getString(configData, 'github_token') ||
      this.getDefaultGithubToken();
    config.gitlabToken =
      this.getString(configData, 'gitlab_token') || this.getProjectEnv(repository, 'GITLAB_TOKEN');
    config.gitlabUrl =
      this.getString(configData, 'gitlab_url') || this.getProjectEnv(repository, 'GITLAB_URL');
    config.storeData = this.storeDataAt;
    config.gitRepositoryLocation =
      this.getString(configData, 'git_repository_location') ||
      this.getProjectEnv(repository, 'GIT_REPOSITORY_PATH') ||
      '';
    config.deploymentFrequencyTargets = this.normalizeDeploymentFrequencyTargets(configData);
    config.testTargets = this.normalizeTestTargets(configData);
    config.mainBranch = this.getString(configData, 'main_branch');
    config.dashboardStartDate = this.getString(configData, 'dashboard_start_date');
    config.dashboardEndDate = this.getString(configData, 'dashboard_end_date');

    let logLevel: string = 'CRITICAL';
    const configuredLogLevel = this.getString(configData, 'log_level');
    if (configuredLogLevel) {
      logLevel = configuredLogLevel;
    }
    const projectLogLevel = this.getProjectEnv(repository, 'LOGGING_LEVEL');
    if (projectLogLevel) {
      logLevel = projectLogLevel;
    }

    const VALID_LOG_LEVELS = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL'];
    if (!VALID_LOG_LEVELS.includes(logLevel)) {
      this.logger?.warn(
        `Invalid log level "${logLevel}". Valid values: ${VALID_LOG_LEVELS.join(', ')}. Falling back to CRITICAL.`
      );
      logLevel = 'CRITICAL';
    }

    config.loggingLevel = logLevel as Configuration['loggingLevel'];

    config.jiraUrl =
      this.getString(configData, 'jira_url') || this.getProjectEnv(repository, 'JIRA_URL');
    config.jiraEmail =
      this.getString(configData, 'jira_email') || this.getProjectEnv(repository, 'JIRA_EMAIL');
    config.jiraToken =
      this.getString(configData, 'jira_token') || this.getProjectEnv(repository, 'JIRA_TOKEN');
    config.jiraProject =
      this.getString(configData, 'jira_project') || this.getProjectEnv(repository, 'JIRA_PROJECT');

    const issuesProvider =
      this.getString(configData, 'issues_provider') ||
      this.getProjectEnv(repository, 'ISSUES_PROVIDER');
    const normalizedIssuesProvider = issuesProvider?.toLowerCase();
    if (
      normalizedIssuesProvider &&
      !['jira', 'github', 'jira-csv'].includes(normalizedIssuesProvider)
    ) {
      this.logger?.warn(
        `Invalid issues_provider "${issuesProvider}". Valid values: jira, github, jira-csv. Falling back to jira.`
      );
    }
    config.issuesProvider =
      normalizedIssuesProvider === 'github'
        ? 'github'
        : normalizedIssuesProvider === 'jira-csv'
          ? 'jira-csv'
          : normalizedIssuesProvider === 'jira'
            ? 'jira'
            : undefined;
    config.sonarUrl =
      this.getString(configData, 'sonar_url') || this.getProjectEnv(repository, 'SONAR_URL');
    config.sonarToken =
      this.getString(configData, 'sonar_token') || this.getProjectEnv(repository, 'SONAR_TOKEN');
    config.sonarProject =
      this.getString(configData, 'sonar_project') ||
      this.getProjectEnv(repository, 'SONAR_PROJECT');
    config.sonarLocalRunnerToken = this.getString(configData, 'sonar_local_runner_token');
    config.aromadrUrl =
      this.getString(configData, 'aromadr_url') ||
      this.getProjectEnv(repository, 'AROMADR_URL') ||
      'http://localhost:3000';
    config.storeLogs = this.resolveStoreLogs(configData, repository);
    config.timezone =
      this.getString(configData, 'timezone') ||
      this.getProjectEnv(repository, 'SMM_TIMEZONE') ||
      'UTC';
    config.restCacheTtlSeconds = this.resolveRestCacheTtlSeconds(configData, repository);
    config.validate();

    return config;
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

    const obj = project as JsonObject;

    const stringFields = [
      'git_provider',
      'github_token',
      'gitlab_token',
      'gitlab_url',
      'github_repository',
      'git_repository_location',
      'main_branch',
      'dashboard_start_date',
      'dashboard_end_date',
      'log_level',
      'jira_url',
      'jira_email',
      'jira_token',
      'jira_project',
      'issues_provider',
      'sonar_url',
      'sonar_token',
      'sonar_project',
      'sonar_local_runner_token',
      'aromadr_url',
      'timezone',
    ];

    for (const field of stringFields) {
      if (
        field in obj &&
        obj[field] !== undefined &&
        obj[field] !== null &&
        typeof obj[field] !== 'string'
      ) {
        throw new Error(
          `smm_config.json at ${configPath}: projects[${index}].${field} must be a string, got ${typeof obj[field]}.`
        );
      }
    }

    if (
      'store_logs' in obj &&
      obj.store_logs !== undefined &&
      typeof obj.store_logs !== 'boolean'
    ) {
      throw new Error(
        `smm_config.json at ${configPath}: projects[${index}].store_logs must be a boolean, got ${typeof obj.store_logs}.`
      );
    }

    if ('rest_cache_ttl_seconds' in obj && obj.rest_cache_ttl_seconds !== undefined) {
      if (
        typeof obj.rest_cache_ttl_seconds !== 'number' ||
        !Number.isInteger(obj.rest_cache_ttl_seconds) ||
        obj.rest_cache_ttl_seconds < 0
      ) {
        throw new Error(
          `smm_config.json at ${configPath}: projects[${index}].rest_cache_ttl_seconds must be a non-negative integer, got ${typeof obj.rest_cache_ttl_seconds === 'number' ? obj.rest_cache_ttl_seconds : typeof obj.rest_cache_ttl_seconds}.`
        );
      }
    }

    if ('deployment_frequency_targets' in obj && obj.deployment_frequency_targets !== undefined) {
      if (!Array.isArray(obj.deployment_frequency_targets)) {
        throw new Error(
          `smm_config.json at ${configPath}: projects[${index}].deployment_frequency_targets must be an array, got ${typeof obj.deployment_frequency_targets}.`
        );
      }

      for (let t = 0; t < obj.deployment_frequency_targets.length; t++) {
        const target = obj.deployment_frequency_targets[t];
        if (
          target === null ||
          target === undefined ||
          typeof target !== 'object' ||
          Array.isArray(target)
        ) {
          throw new Error(
            `smm_config.json at ${configPath}: projects[${index}].deployment_frequency_targets[${t}] must be an object, got ${Array.isArray(target) ? 'array' : typeof target}.`
          );
        }
        const targetObj = target as JsonObject;
        if (typeof targetObj.pipeline !== 'string') {
          throw new Error(
            `smm_config.json at ${configPath}: projects[${index}].deployment_frequency_targets[${t}].pipeline must be a string.`
          );
        }
        if (typeof targetObj.job !== 'string') {
          throw new Error(
            `smm_config.json at ${configPath}: projects[${index}].deployment_frequency_targets[${t}].job must be a string.`
          );
        }
      }
    }

    if ('test_targets' in obj && obj.test_targets !== undefined) {
      if (!Array.isArray(obj.test_targets)) {
        throw new Error(
          `smm_config.json at ${configPath}: projects[${index}].test_targets must be an array, got ${typeof obj.test_targets}.`
        );
      }

      for (let t = 0; t < obj.test_targets.length; t++) {
        const target = obj.test_targets[t];
        if (
          target === null ||
          target === undefined ||
          typeof target !== 'object' ||
          Array.isArray(target)
        ) {
          throw new Error(
            `smm_config.json at ${configPath}: projects[${index}].test_targets[${t}] must be an object, got ${Array.isArray(target) ? 'array' : typeof target}.`
          );
        }
        const targetObj = target as JsonObject;
        if (typeof targetObj.pipeline !== 'string') {
          throw new Error(
            `smm_config.json at ${configPath}: projects[${index}].test_targets[${t}].pipeline must be a string.`
          );
        }
        if (typeof targetObj.job !== 'string') {
          throw new Error(
            `smm_config.json at ${configPath}: projects[${index}].test_targets[${t}].job must be a string.`
          );
        }
        if (targetObj.kind !== undefined) {
          if (typeof targetObj.kind !== 'string') {
            throw new Error(
              `smm_config.json at ${configPath}: projects[${index}].test_targets[${t}].kind must be a string.`
            );
          }
          if (!isTestTargetKind(targetObj.kind.trim())) {
            throw new Error(
              `smm_config.json at ${configPath}: projects[${index}].test_targets[${t}].kind must be one of: ${TEST_TARGET_KINDS.join(', ')}.`
            );
          }
        }
      }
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
