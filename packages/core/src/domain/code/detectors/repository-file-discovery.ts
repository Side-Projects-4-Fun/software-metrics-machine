import { promises as fs } from 'fs';
import * as path from 'path';
import {
  createPathMatchers,
  matchesAnyPathPattern,
  matchesIncludePatterns,
  type PatternList,
} from '../pattern-filters';

const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.gradle',
  '.idea',
  '.mvn',
  '.next',
  '.turbo',
  '.venv',
  '.vscode',
  '__pycache__',
  'bin',
  'build',
  'coverage',
  'DerivedData',
  'dist',
  'node_modules',
  'obj',
  'out',
  'Pods',
  'target',
  'vendor',
  'venv',
]);

export interface RepositoryFileDiscoveryOptions {
  repositoryPath: string;
  includePatterns?: PatternList;
  ignorePatterns?: PatternList;
}

export class RepositoryFileDiscovery {
  async discover(options: RepositoryFileDiscoveryOptions): Promise<string[]> {
    const root = path.resolve(options.repositoryPath);
    const includeMatchers = createPathMatchers(options.includePatterns, { splitOnNewline: true });
    const ignoreMatchers = createPathMatchers(options.ignorePatterns, { splitOnNewline: true });
    const files = await this.walk(root, root);

    return files
      .filter((filePath) => matchesIncludePatterns(filePath, includeMatchers))
      .filter((filePath) => !matchesAnyPathPattern(filePath, ignoreMatchers))
      .sort((left, right) => left.localeCompare(right));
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

    return files;
  }
}
