import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EnvironmentConfiguration, RepositoryFactory } from '../../../infrastructure';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';
import { TestSmellProviderRegistry } from '../test-smells-provider-factory';
import { CachedTestSmellFetchRepository } from '../repositories/test-smells-fetch-repository';
import { TestSmellRepository } from '../repositories/test-smells-repository';
import type { TestSmellProvider } from '../test-smells-client';
import type { TestSmellFileAnalysis, TestSmellTimestampedStore, TestSmellTarget } from '../types';
import { buildSmell, buildTestAnalysis } from './test-smells-test-data';

const logger = new MockLoggerBuilder().build();

const JEST_TARGET: TestSmellTarget = { language: 'typescript', framework: 'jest' };

function createProvider(
  detectFileTestSmells: TestSmellProvider['detectFileTestSmells']
): TestSmellProvider {
  return {
    provider: 'aromadr',
    targets: [JEST_TARGET],
    detectFileTestSmells,
  };
}

describe('TestSmellFetchRepository', () => {
  let root: string;
  let repositoryRoot: string;
  let configuration: EnvironmentConfiguration;

  async function writeTestFile(relativePath: string): Promise<void> {
    const absolutePath = path.join(repositoryRoot, relativePath);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, 'it("adds numbers", () => {});', 'utf8');
  }

  function createRepository(provider: TestSmellProvider): CachedTestSmellFetchRepository {
    return new CachedTestSmellFetchRepository(
      new TestSmellProviderRegistry([provider]),
      configuration,
      logger
    );
  }

  function createReadRepository(): TestSmellRepository {
    const store = RepositoryFactory.create<TestSmellTimestampedStore<TestSmellFileAnalysis[]>>(
      path.join(configuration.getTestSmellsPath(), 'test-smells.json'),
      logger,
      configuration
    );

    return new TestSmellRepository(store);
  }

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-test-smells-fetch-'));
    repositoryRoot = path.join(root, 'repository');
    configuration = new EnvironmentConfiguration({
      storeData: root,
      gitProvider: 'github',
      githubRepository: 'owner/repo',
      gitRepositoryLocation: repositoryRoot,
    });
    await writeTestFile('src/app.spec.ts');
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('analyzes discovered test files and persists the normalized result', async () => {
    const detectFileTestSmells = vi
      .fn<TestSmellProvider['detectFileTestSmells']>()
      .mockResolvedValue({
        tests: [
          buildTestAnalysis({
            name: 'adds numbers',
            suiteName: 'App',
            smells: [buildSmell('AssertionRoulette', { startLine: 6 })],
          }),
        ],
      });
    const repository = createRepository(createProvider(detectFileTestSmells));

    const analyses = await repository.fetchTestSmells();

    expect(detectFileTestSmells).toHaveBeenCalledWith({
      language: 'typescript',
      framework: 'jest',
      testFileContent: 'it("adds numbers", () => {});',
    });
    expect(analyses).toHaveLength(1);
    expect(analyses[0]).toMatchObject({
      filePath: 'src/app.spec.ts',
      language: 'typescript',
      framework: 'jest',
      tests: [{ name: 'adds numbers', suiteName: 'App', smells: [{ name: 'AssertionRoulette' }] }],
    });

    expect(await createReadRepository().loadTestSmells()).toEqual(analyses);
  });

  it('records per-file failures and continues with the remaining files', async () => {
    await writeTestFile('src/broken.spec.ts');
    const detectFileTestSmells = vi
      .fn<TestSmellProvider['detectFileTestSmells']>()
      .mockResolvedValueOnce({
        tests: [
          buildTestAnalysis({
            name: 'adds numbers',
            suiteName: 'App',
            smells: [buildSmell('AssertionRoulette', { startLine: 6 })],
          }),
        ],
      })
      .mockRejectedValueOnce(new Error('unsupported syntax'));
    const repository = createRepository(createProvider(detectFileTestSmells));

    const analyses = await repository.fetchTestSmells();

    expect(analyses).toHaveLength(2);
    expect(analyses[0]).toMatchObject({
      filePath: 'src/app.spec.ts',
      tests: [{ name: 'adds numbers' }],
    });
    expect(analyses[1]).toMatchObject({
      filePath: 'src/broken.spec.ts',
      error: 'unsupported syntax',
      tests: [],
    });
  });

  it('records an unsupported target when no provider can analyze the file', async () => {
    await writeTestFile('src/test/java/AppTest.java');
    const detectFileTestSmells = vi
      .fn<TestSmellProvider['detectFileTestSmells']>()
      .mockResolvedValue({
        tests: [
          buildTestAnalysis({
            name: 'adds numbers',
            suiteName: 'App',
            smells: [buildSmell('AssertionRoulette', { startLine: 6 })],
          }),
        ],
      });
    const repository = createRepository(createProvider(detectFileTestSmells));

    const analyses = await repository.fetchTestSmells();

    expect(detectFileTestSmells).toHaveBeenCalledTimes(1);
    expect(analyses).toHaveLength(2);
    expect(analyses[0].filePath).toBe('src/app.spec.ts');
    expect(analyses[0].tests[0].name).toBe('adds numbers');
    expect(analyses[1].filePath).toBe('src/test/java/AppTest.java');
    expect(analyses[1].error).toBe('no test smell provider supports java with junit');
  });

  it('filters discovered files by language', async () => {
    const detectFileTestSmells = vi
      .fn<TestSmellProvider['detectFileTestSmells']>()
      .mockResolvedValue({
        tests: [
          buildTestAnalysis({
            name: 'adds numbers',
            suiteName: 'App',
            smells: [buildSmell('AssertionRoulette', { startLine: 6 })],
          }),
        ],
      });
    const repository = createRepository(createProvider(detectFileTestSmells));

    const analyses = await repository.fetchTestSmells({ language: 'java' });

    expect(analyses).toEqual([]);
    expect(detectFileTestSmells).not.toHaveBeenCalled();
  });

  it('requires a local repository location', async () => {
    configuration.gitRepositoryLocation = '';
    const repository = createRepository(
      createProvider(vi.fn<TestSmellProvider['detectFileTestSmells']>())
    );

    await expect(repository.fetchTestSmells()).rejects.toThrow(
      'Git repository location is required for test smell detection'
    );
  });
});
