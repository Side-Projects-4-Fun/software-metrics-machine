import {
  EnvironmentConfiguration,
  type ConfigurableDeploymentFrequencyTarget,
  type ConfigurableTestTarget,
} from '../../infrastructure/configuration';

export class TestConfigurationBuilder {
  private getPathFromGitProviderValue = '/tmp';
  private baseDirectoryValue?: string;
  private sonarqubePathValue?: string;
  private values: Partial<EnvironmentConfiguration> = {};

  withGetPathFromGitProvider(path: string): this {
    this.getPathFromGitProviderValue = path;
    return this;
  }

  withBaseDirectory(path: string): this {
    this.baseDirectoryValue = path;
    return this;
  }

  withSonarqubePath(path: string): this {
    this.sonarqubePathValue = path;
    return this;
  }

  withDeploymentFrequencyTargets(targets: ConfigurableDeploymentFrequencyTarget[]): this {
    this.values.getDeploymentFrequencyTargets = (): ConfigurableDeploymentFrequencyTarget[] =>
      targets;
    return this;
  }

  withTestTargets(targets: ConfigurableTestTarget[]): this {
    this.values.getTestTargets = (): ConfigurableTestTarget[] => targets;
    return this;
  }

  withExtra<Key extends keyof EnvironmentConfiguration>(
    key: Key,
    value: EnvironmentConfiguration[Key]
  ): this {
    this.values[key] = value;
    return this;
  }

  build(): EnvironmentConfiguration {
    const configuration = new EnvironmentConfiguration(this.values);
    configuration.getPathFromGitProvider = (): string => this.getPathFromGitProviderValue;

    if (this.baseDirectoryValue !== undefined) {
      configuration.getBaseDirectory = (): string => this.baseDirectoryValue as string;
    }

    if (this.sonarqubePathValue !== undefined) {
      configuration.getSonarqubePath = (): string => this.sonarqubePathValue as string;
    }

    return configuration;
  }
}
