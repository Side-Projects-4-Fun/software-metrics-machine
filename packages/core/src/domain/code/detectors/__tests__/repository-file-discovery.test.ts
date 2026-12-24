import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositoryFileDiscovery } from '../repository-file-discovery';

describe('RepositoryFileDiscovery', () => {
  let root: string;
  const discovery = new RepositoryFileDiscovery();

  async function writeFile(relativePath: string): Promise<void> {
    const absolutePath = path.join(root, relativePath);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, 'content', 'utf8');
  }

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-repository-files-'));
    await writeFile('src/app.ts');
    await writeFile('src/app.test.ts');
    await writeFile('node_modules/pkg/index.js');
    await writeFile('dist/app.js');
    await writeFile('coverage/lcov.info');
    await writeFile('README.md');
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('discovers repository files in sorted order and skips ignored directories', async () => {
    const files = await discovery.discover({ repositoryPath: root });

    expect(files).toEqual(['README.md', 'src/app.test.ts', 'src/app.ts']);
  });

  it('applies include and ignore patterns', async () => {
    const files = await discovery.discover({
      repositoryPath: root,
      includePatterns: 'src/**',
      ignorePatterns: '**/*.test.ts',
    });

    expect(files).toEqual(['src/app.ts']);
  });
});
