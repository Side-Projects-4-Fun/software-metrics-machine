import type { Logger } from '@smmachine/utils';
import type { Configuration } from '../../infrastructure';
import { AromaDrTestSmellProvider } from '../aromadr/aromadr-provider';
import type { ITestSmellProvider } from './test-smells-client';
import type { TestSmellFramework, TestSmellLanguage, TestSmellTarget } from './types';

export class TestSmellProviderRegistry {
  constructor(private readonly providers: readonly ITestSmellProvider[]) {}

  findAll(): readonly ITestSmellProvider[] {
    return this.providers;
  }

  findForTarget(
    language: TestSmellLanguage,
    framework: TestSmellFramework
  ): ITestSmellProvider | undefined {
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
    configuration: Configuration,
    logger: Logger,
    aromadrUrl?: string
  ): TestSmellProviderRegistry {
    const providers: ITestSmellProvider[] = [
      new AromaDrTestSmellProvider(
        aromadrUrl ?? configuration.aromadrUrl ?? 'http://localhost:3000',
        logger
      ),
    ];

    return new TestSmellProviderRegistry(providers);
  }
}
