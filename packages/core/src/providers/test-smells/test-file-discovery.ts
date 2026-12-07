import { promises as fs } from 'fs';
import path from 'path';
import {
  createPathMatchers,
  matchesAnyPathPattern,
  matchesIncludePatterns,
} from '../../domain/code/pattern-filters';
import {
  DEFAULT_TEST_SMELL_FRAMEWORKS,
  type TestSmellFramework,
  type TestSmellLanguage,
} from './types';

const LANGUAGE_BY_EXTENSION: Record<string, TestSmellLanguage> = {
  '.cjs': 'javascript',
  '.cs': 'csharp',
  '.java': 'java',
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
  '.py': 'python',
  '.ts': 'typescript',
  '.tsx': 'typescript',
};

const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.next',
  '.turbo',
  '.venv',
  '__pycache__',
  'bin',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'obj',
  'out',
  'target',
  'vendor',
  'venv',
]);

const DEFAULT_LIMIT = 500;

export interface TestFileDiscoveryOptions {
  repositoryPath: string;
  language?: TestSmellLanguage;
  framework?: TestSmellFramework;
  includePatterns?: string | string[];
  ignorePatterns?: string | string[];
  limit?: number;
}

export interface DiscoveredTestFile {
  filePath: string;
  absolutePath: string;
  language: TestSmellLanguage;
  framework: TestSmellFramework;
}

export class TestFileDiscovery {
  async discover(options: TestFileDiscoveryOptions): Promise<DiscoveredTestFile[]> {
    const root = path.resolve(options.repositoryPath);
    const includeMatchers = createPathMatchers(options.includePatterns, { splitOnNewline: true });
    const ignoreMatchers = createPathMatchers(options.ignorePatterns, { splitOnNewline: true });
    const limit = options.limit ?? DEFAULT_LIMIT;
    const files = await this.walk(root, root);

    return files
      .map((filePath) => this.toDiscoveredFile(root, filePath))
      .filter((file): file is DiscoveredTestFile => file !== undefined)
      .filter((file) => !options.language || file.language === options.language)
      .filter((file) => !options.framework || file.framework === options.framework)
      .filter((file) => matchesIncludePatterns(file.filePath, includeMatchers))
      .filter((file) => !matchesAnyPathPattern(file.filePath, ignoreMatchers))
      .slice(0, limit);
  }

  private toDiscoveredFile(root: string, filePath: string): DiscoveredTestFile | undefined {
    const language = LANGUAGE_BY_EXTENSION[path.extname(filePath).toLowerCase()];

    if (!language || !this.isTestFile(filePath, language)) {
      return undefined;
    }

    return {
      filePath,
      absolutePath: path.join(root, filePath),
      language,
      framework: DEFAULT_TEST_SMELL_FRAMEWORKS[language] ?? 'jest',
    };
  }

  private isTestFile(filePath: string, language: TestSmellLanguage): boolean {
    const normalized = filePath.replace(/\\/g, '/');
    const basename = path.posix.basename(normalized);

    switch (language) {
      case 'javascript':
      case 'typescript':
        return (
          /(^|\/)(__tests__|tests?|spec)\//i.test(normalized) ||
          /\.(test|spec)\.[cm]?[jt]sx?$/i.test(basename)
        );
      case 'java':
        return /(^|\/)src\/test\//i.test(normalized) || /(Test|Tests|IT)\.java$/i.test(basename);
      case 'python':
        return /^test_.+\.py$/i.test(basename) || /.+_test\.py$/i.test(basename);
      case 'csharp':
        return (
          /(^|\/)(Tests?|Specs?)\//i.test(normalized) || /(Tests?|Specs?)\.cs$/i.test(basename)
        );
      default:
        return false;
    }
  }

  private async walk(root: string, current: string): Promise<string[]> {
    const entries = await fs.readdir(current, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
      const absolutePath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        if (!IGNORED_DIRECTORIES.has(entry.name)) {
          files.push(...(await this.walk(root, absolutePath)));
        }
        continue;
      }

      if (entry.isFile()) {
        files.push(path.relative(root, absolutePath).replace(/\\/g, '/'));
      }
    }

    return files.sort((left, right) => left.localeCompare(right));
  }
}
