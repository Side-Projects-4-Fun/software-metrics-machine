import {
  buildDetectionReport,
  isTestDirectorySegment,
  isTestFilePath,
  normalizeRepositoryFilePath,
  type DetectionMatch,
  type DetectionReport,
  type Detector,
} from '../../../detectors';

const SOURCE_EXTENSIONS = new Set([
  '.c',
  '.cc',
  '.cpp',
  '.cs',
  '.cts',
  '.cxx',
  '.dart',
  '.ex',
  '.exs',
  '.go',
  '.groovy',
  '.java',
  '.js',
  '.jsx',
  '.kt',
  '.kts',
  '.mjs',
  '.mts',
  '.php',
  '.py',
  '.rb',
  '.rs',
  '.scala',
  '.swift',
  '.ts',
  '.tsx',
]);

const TEST_ONLY_EXTENSIONS = new Set(['.feature']);

export interface ProductionFileTestMapping {
  productionFile: string;
  testFiles: string[];
  testFileCount: number;
  isOneToOne: boolean;
}

export interface OneToOneTestFilesSummary {
  totalProductionFiles: number;
  totalTestFiles: number;
  oneToOnePairs: number;
  oneToOnePercent: number;
  productionFilesWithoutTests: number;
  productionFilesWithMultipleTests: number;
  orphanTestFileCount: number;
  orphanTestFiles: string[];
  testFilesPerProductionFile: number;
}

interface ParsedPath {
  directories: string[];
  basename: string;
  stem: string;
  extension: string;
}

export class OneToOneTestFilesDetector implements Detector<ProductionFileTestMapping, string[]> {
  readonly id = 'code-one-to-one-test-files';
  readonly namespace = 'code' as const;
  readonly description =
    'Proportion of production files mapped to exactly one test file (1:1), indicating tests coupled to production code.';

  detect(files: string[]): DetectionReport<ProductionFileTestMapping> {
    const normalizedFiles = this.normalizeFiles(files);
    const testFiles = normalizedFiles.filter((filePath) => this.isTestFile(filePath));
    const productionFiles = normalizedFiles.filter((filePath) => this.isProductionFile(filePath));
    const productionSet = new Set(productionFiles);
    const productionByPathLower = this.indexByLowerPath(productionFiles);
    const productionByStem = this.indexByStem(productionFiles);
    const testFilesByProduction = new Map<string, string[]>();
    const orphanTestFiles: string[] = [];

    for (const productionFile of productionFiles) {
      testFilesByProduction.set(productionFile, []);
    }

    for (const testFile of testFiles) {
      const productionFile = this.matchProductionFile(
        testFile,
        productionSet,
        productionByPathLower,
        productionByStem
      );

      if (!productionFile) {
        orphanTestFiles.push(testFile);
        continue;
      }

      testFilesByProduction.get(productionFile)?.push(testFile);
    }

    const mappings = productionFiles.map((productionFile): ProductionFileTestMapping => {
      const mappedTestFiles = [...(testFilesByProduction.get(productionFile) ?? [])].sort(
        (left, right) => left.localeCompare(right)
      );

      return {
        productionFile,
        testFiles: mappedTestFiles,
        testFileCount: mappedTestFiles.length,
        isOneToOne: mappedTestFiles.length === 1,
      };
    });
    const matched = mappings
      .filter((item) => item.isOneToOne)
      .map((item) => ({ item, evidence: this.buildEvidence(item) }));
    const unmatched = mappings.filter((item) => !item.isOneToOne);
    const report = buildDetectionReport({
      detectorId: this.id,
      namespace: this.namespace,
      total: mappings.length,
      matched,
      unmatched,
    });

    return {
      ...report,
      summary: {
        totalProductionFiles: productionFiles.length,
        totalTestFiles: testFiles.length,
        oneToOnePairs: matched.length,
        oneToOnePercent: report.matchPercent,
        productionFilesWithoutTests: unmatched.filter((item) => item.testFileCount === 0).length,
        productionFilesWithMultipleTests: unmatched.filter((item) => item.testFileCount > 1).length,
        orphanTestFileCount: orphanTestFiles.length,
        orphanTestFiles: orphanTestFiles.sort((left, right) => left.localeCompare(right)),
        testFilesPerProductionFile:
          productionFiles.length === 0
            ? 0
            : Math.round((testFiles.length / productionFiles.length) * 100) / 100,
      },
    };
  }

  private normalizeFiles(files: string[]): string[] {
    const normalized = new Set<string>();

    for (const file of files) {
      const filePath = normalizeRepositoryFilePath(file);
      if (filePath) {
        normalized.add(filePath);
      }
    }

    return Array.from(normalized).sort((left, right) => left.localeCompare(right));
  }

  private isTestFile(filePath: string): boolean {
    if (!isTestFilePath(filePath)) {
      return false;
    }

    const extension = this.extensionOf(filePath);
    return SOURCE_EXTENSIONS.has(extension) || TEST_ONLY_EXTENSIONS.has(extension);
  }

  private isProductionFile(filePath: string): boolean {
    if (isTestFilePath(filePath)) {
      return false;
    }

    return SOURCE_EXTENSIONS.has(this.extensionOf(filePath));
  }

  private extensionOf(filePath: string): string {
    return this.parsePath(filePath).extension.toLowerCase();
  }

  private indexByLowerPath(productionFiles: string[]): Map<string, string[]> {
    const index = new Map<string, string[]>();

    for (const productionFile of productionFiles) {
      const key = productionFile.toLowerCase();
      const entries = index.get(key) ?? [];
      entries.push(productionFile);
      index.set(key, entries);
    }

    return index;
  }

  private indexByStem(productionFiles: string[]): Map<string, string[]> {
    const index = new Map<string, string[]>();

    for (const productionFile of productionFiles) {
      const parsed = this.parsePath(productionFile);
      const key = this.stemKey(parsed.stem, parsed.extension);
      const entries = index.get(key) ?? [];
      entries.push(productionFile);
      index.set(key, entries);
    }

    return index;
  }

  private matchProductionFile(
    testFile: string,
    productionSet: Set<string>,
    productionByPathLower: Map<string, string[]>,
    productionByStem: Map<string, string[]>
  ): string | undefined {
    const parsed = this.parsePath(testFile);
    const productionStem = this.deriveProductionStem(parsed.stem);

    if (!productionStem) {
      return undefined;
    }

    const extensions = this.productionExtensions(parsed.extension);
    const candidatePaths = this.candidateProductionPaths(
      parsed.directories,
      productionStem,
      extensions
    );

    for (const candidate of candidatePaths) {
      if (productionSet.has(candidate)) {
        return candidate;
      }
    }

    for (const candidate of candidatePaths) {
      const matches = productionByPathLower.get(candidate.toLowerCase());

      if (matches?.length === 1) {
        return matches[0];
      }
    }

    return this.matchByStem(parsed, productionStem, extensions, productionByStem);
  }

  private matchByStem(
    parsed: ParsedPath,
    productionStem: string,
    extensions: string[],
    productionByStem: Map<string, string[]>
  ): string | undefined {
    const candidates = new Set<string>();

    for (const extension of extensions) {
      for (const candidate of productionByStem.get(this.stemKey(productionStem, extension)) ?? []) {
        candidates.add(candidate);
      }
    }

    if (candidates.size === 1) {
      return Array.from(candidates)[0];
    }

    if (candidates.size > 1) {
      const strippedDirectories = parsed.directories.filter(
        (segment) => !isTestDirectorySegment(segment)
      );
      const suffixes = extensions.map((extension) =>
        [...strippedDirectories, `${productionStem}${extension}`].join('/').toLowerCase()
      );
      const suffixMatches = Array.from(candidates).filter((candidate) => {
        const lowerCandidate = candidate.toLowerCase();
        return suffixes.some(
          (suffix) => lowerCandidate === suffix || lowerCandidate.endsWith(`/${suffix}`)
        );
      });

      if (suffixMatches.length === 1) {
        return suffixMatches[0];
      }
    }

    return undefined;
  }

  private deriveProductionStem(stem: string): string | undefined {
    let candidate = stem;
    candidate = candidate.replace(/(?:\.test-d|\.test|\.spec|\.cy)$/i, '');
    candidate = candidate.replace(/^test_/i, '');
    candidate = candidate.replace(/_(?:tests?|specs?)$/i, '');
    candidate = candidate.replace(/(?:Tests|Test|ITCase|Specs|Spec|IT)$/, '');

    if (candidate.startsWith('Test') && candidate.length > 4) {
      candidate = candidate.slice(4);
    }

    if (!candidate || candidate === stem) {
      return undefined;
    }

    return candidate;
  }

  private productionExtensions(extension: string): string[] {
    const lowerExtension = extension.toLowerCase();

    if (lowerExtension === '.mts' || lowerExtension === '.cts') {
      return [extension, '.ts'];
    }

    return [extension];
  }

  private candidateProductionPaths(
    directories: string[],
    productionStem: string,
    extensions: string[]
  ): string[] {
    const candidateDirectories = this.candidateDirectories(directories);
    const candidates = new Set<string>();

    for (const directory of candidateDirectories) {
      for (const extension of extensions) {
        const basename = `${productionStem}${extension}`;
        candidates.add(directory.length === 0 ? basename : `${directory.join('/')}/${basename}`);
      }
    }

    return Array.from(candidates);
  }

  private candidateDirectories(directories: string[]): string[][] {
    const candidates: string[][] = [directories];

    for (let index = 1; index < directories.length; index += 1) {
      const previous = directories[index - 1].toLowerCase();
      const current = directories[index].toLowerCase();

      if (previous === 'src' && (current === 'test' || current === 'androidtest')) {
        const patched = [...directories];
        patched[index] = 'main';
        candidates.push(patched);
      }
    }

    const stripped = directories.filter((segment) => !isTestDirectorySegment(segment));
    if (stripped.length !== directories.length) {
      candidates.push(stripped);

      for (const root of ['src', 'app', 'lib']) {
        if (stripped[0]?.toLowerCase() !== root) {
          candidates.push([root, ...stripped]);
        }
      }
    }

    const seen = new Set<string>();
    return candidates.filter((candidate) => {
      const key = candidate.join('/').toLowerCase();
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  private parsePath(filePath: string): ParsedPath {
    const segments = filePath.split('/');
    const basename = segments[segments.length - 1];
    const extension = this.extname(basename);
    const stem = extension ? basename.slice(0, -extension.length) : basename;

    return {
      directories: segments.slice(0, -1),
      basename,
      stem,
      extension,
    };
  }

  private extname(basename: string): string {
    const lastDot = basename.lastIndexOf('.');

    if (lastDot <= 0) {
      return '';
    }

    return basename.slice(lastDot);
  }

  private stemKey(stem: string, extension: string): string {
    return `${stem.toLowerCase()}|${extension.toLowerCase()}`;
  }

  private buildEvidence(
    item: ProductionFileTestMapping
  ): DetectionMatch<ProductionFileTestMapping>['evidence'] {
    return {
      description: `${item.productionFile} is tested by exactly one test file: ${item.testFiles[0]}`,
      details: {
        productionFile: item.productionFile,
        testFiles: item.testFiles,
        testFileCount: item.testFileCount,
      },
    };
  }
}
