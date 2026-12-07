import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestFileDiscovery } from '../test-file-discovery';

describe('TestFileDiscovery', () => {
  let root: string;
  const discovery = new TestFileDiscovery();

  async function writeFile(relativePath: string, content = 'content'): Promise<void> {
    const absolutePath = path.join(root, relativePath);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, content, 'utf8');
  }

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-aromadr-discovery-'));
    await writeFile('src/app.spec.ts');
    await writeFile('src/app.ts');
    await writeFile('src/helpers.test.js');
    await writeFile('tests/test_service.py');
    await writeFile('src/test/java/com/example/AppTest.java');
    await writeFile('tests/AppTests.cs');
    await writeFile('src/testing/not-a-test.ts');
    await writeFile('node_modules/pkg/ignored.spec.ts');
    await writeFile('README.md');
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it('discovers test files across languages with their default frameworks', async () => {
    const files = await discovery.discover({ repositoryPath: root });

    expect(files.map((file) => [file.filePath, file.language, file.framework])).toEqual([
      ['src/app.spec.ts', 'typescript', 'jest'],
      ['src/helpers.test.js', 'javascript', 'jest'],
      ['src/test/java/com/example/AppTest.java', 'java', 'junit'],
      ['tests/AppTests.cs', 'csharp', 'xunit'],
      ['tests/test_service.py', 'python', 'pytest'],
    ]);
  });

  it('filters by language', async () => {
    const files = await discovery.discover({ repositoryPath: root, language: 'java' });

    expect(files).toHaveLength(1);
    expect(files[0].filePath).toBe('src/test/java/com/example/AppTest.java');
  });

  it('filters by framework', async () => {
    const files = await discovery.discover({ repositoryPath: root, framework: 'jest' });

    expect(files.map((file) => file.filePath)).toEqual(['src/app.spec.ts', 'src/helpers.test.js']);
  });

  it('applies include and ignore patterns', async () => {
    const files = await discovery.discover({
      repositoryPath: root,
      includePatterns: '**/*App*Test*',
      ignorePatterns: '**/*.cs',
    });

    expect(files.map((file) => file.filePath)).toEqual(['src/test/java/com/example/AppTest.java']);
  });

  it('ignores dependency and build directories', async () => {
    const files = await discovery.discover({ repositoryPath: root });

    expect(files.some((file) => file.filePath.includes('node_modules'))).toBe(false);
  });

  it('respects the file limit', async () => {
    const files = await discovery.discover({ repositoryPath: root, limit: 2 });

    expect(files).toHaveLength(2);
  });
});
