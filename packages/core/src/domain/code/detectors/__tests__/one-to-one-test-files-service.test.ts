import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EnvironmentConfiguration } from '../../../../infrastructure';
import { OneToOneTestFilesService } from '../one-to-one-test-files-service';

describe('OneToOneTestFilesService', () => {
  let root: string;

  async function writeFile(relativePath: string): Promise<void> {
    const absolutePath = path.join(root, relativePath);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, 'content', 'utf8');
  }

  function createService(repositoryPath = root): OneToOneTestFilesService {
    return new OneToOneTestFilesService(
      new EnvironmentConfiguration({ gitRepositoryLocation: repositoryPath, storeData: root })
    );
  }

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-one-to-one-test-files-'));
    await writeFile('src/cart.ts');
    await writeFile('src/cart.test.ts');
    await writeFile('src/pricing.ts');
    await writeFile('node_modules/pkg/index.js');
    await writeFile('node_modules/pkg/index.test.js');
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('detects one-to-one test files from the configured repository', async () => {
    const report = await createService().detectOneToOneTestFiles();

    expect(report.detectorId).toBe('code-one-to-one-test-files');
    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.matched[0].item).toEqual({
      productionFile: 'src/cart.ts',
      testFiles: ['src/cart.test.ts'],
      testFileCount: 1,
      isOneToOne: true,
    });
  });

  it('applies include and ignore patterns', async () => {
    const report = await createService().detectOneToOneTestFiles({
      includePatterns: 'src/**',
      ignorePatterns: '**/pricing.ts',
    });

    expect(report.total).toBe(1);
    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(100);
  });

  it('throws when no repository location is configured', async () => {
    const service = new OneToOneTestFilesService(new EnvironmentConfiguration({ storeData: root }));

    await expect(service.detectOneToOneTestFiles()).rejects.toThrow(
      'Git repository location is required for the one-to-one test files detector'
    );
  });
});
