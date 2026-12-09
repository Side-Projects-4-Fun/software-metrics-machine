import type { Logger } from '@smmachine/utils';
import type { EnvironmentConfiguration } from '../../infrastructure';
import { AromaDrTestSmellProvider } from '../aromadr/aromadr-provider';
import type { TestSmellProvider } from './test-smells-client';
import type { TestSmellFramework, TestSmellLanguage, TestSmellTarget } from './types';

export class TestSmellProviderRegistry {
  constructor(private readonly providers: readonly TestSmellProvider[]) {}

  findAll(): readonly TestSmellProvider[] {
    return this.providers;
  }

  findForTarget(
    language: TestSmellLanguage,
    framework: TestSmellFramework
  ): TestSmellProvider | undefined {
    return this.providers.find((provider) =>
      provider.targets.some(
        (target) => target.language === language && target.framework === framework
      )
    );
  }

  getTargets(): TestSmellTarget[] {
    return this.providers.flatMap((provider) => provider.targets);
  }
}

export class TestSmellProviderFactory {
  static create(
    configuration: EnvironmentConfiguration,
    logger: Logger,
    aromadrUrl?: string
  ): TestSmellProviderRegistry {
    const providers: TestSmellProvider[] = [
      new AromaDrTestSmellProvider(
        aromadrUrl ?? configuration.aromadrUrl ?? 'http://localhost:3000',
        logger
      ),
    ];

    return new TestSmellProviderRegistry(providers);
  }
}
