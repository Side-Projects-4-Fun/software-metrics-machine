import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from 'commander';
import { commands } from '../../src';
import {
  AromaDrLocalAnalysis,
  BigOService,
  CodemaatFactory,
  CodemaatService,
  EnvironmentConfiguration,
  GitFactory,
  OneToOneTestFilesService,
  PairingService,
  TestSmellsService,
  buildDetectionReport,
  type CodeMetricsRepository,
} from '@smmachine/core';
import { Logger } from '@smmachine/utils';

type FetchCommits = ReturnType<typeof GitFactory.create>['fetchCommits'];
type PairingIndex = PairingService['getPairingIndex'];
type CodeMaatFetch = ReturnType<typeof CodemaatFactory.createWriteRepository>['fetch'];

function createCodeMetricsRepository(): CodeMetricsRepository {
  return {
    getCodeChurn: vi.fn<CodeMetricsRepository['getCodeChurn']>().mockResolvedValue({ data: [] }),
    getCodeChurnHistory: vi
      .fn<CodeMetricsRepository['getCodeChurnHistory']>()
      .mockResolvedValue([]),
    getAuthorChurn: vi.fn<CodeMetricsRepository['getAuthorChurn']>().mockResolvedValue([]),
    getFileCoupling: vi.fn<CodeMetricsRepository['getFileCoupling']>().mockResolvedValue([]),
    getFileCouplingHistory: vi
      .fn<CodeMetricsRepository['getFileCouplingHistory']>()
      .mockResolvedValue([]),
    getLayeredCoupling: vi.fn<CodeMetricsRepository['getLayeredCoupling']>().mockResolvedValue([]),
    getLayeredCouplingHistory: vi
      .fn<CodeMetricsRepository['getLayeredCouplingHistory']>()
      .mockResolvedValue([]),
    getEntityChurn: vi.fn<CodeMetricsRepository['getEntityChurn']>().mockResolvedValue([]),
    getEntityChurnHistory: vi
      .fn<CodeMetricsRepository['getEntityChurnHistory']>()
      .mockResolvedValue([]),
    getEntityEffort: vi.fn<CodeMetricsRepository['getEntityEffort']>().mockResolvedValue([]),
    getEntityEffortHistory: vi
      .fn<CodeMetricsRepository['getEntityEffortHistory']>()
      .mockResolvedValue([]),
    getEntityOwnership: (): Promise<never[]> => Promise.resolve([]),
    getEntityOwnershipHistory: vi
      .fn<CodeMetricsRepository['getEntityOwnershipHistory']>()
      .mockResolvedValue([]),
  };
}

describe('cli: Code Commands', () => {
  let program: Command;
  let fetchCommits: ReturnType<typeof vi.fn<FetchCommits>>;
  let fetchCodeMaat: ReturnType<typeof vi.fn<CodeMaatFetch>>;
  let listFilesSpy: ReturnType<typeof vi.spyOn>;
  let analyzeFileSpy: ReturnType<typeof vi.spyOn>;
  let pairingIndexSpy: ReturnType<typeof vi.fn<PairingIndex>>;
  let getCodeChurnSpy: ReturnType<typeof vi.spyOn>;
  let getAuthorChurnSpy: ReturnType<typeof vi.spyOn>;
  let getFileCouplingSpy: ReturnType<typeof vi.spyOn>;
  let getEntityEffortSpy: ReturnType<typeof vi.spyOn>;
  let getEntityOwnershipSpy: ReturnType<typeof vi.spyOn>;
  let detectTestSmellsSpy: ReturnType<typeof vi.spyOn>;
  let detectOneToOneTestFilesSpy: ReturnType<typeof vi.spyOn>;
  let aromaDrRunSpy: ReturnType<typeof vi.spyOn>;
  let consoleSpy: ReturnType<typeof vi.spyOn>;

  const getOutput = () =>
    consoleSpy.mock.calls
      .flat()
      .filter((value: unknown): value is string => typeof value === 'string')
      .join('\n');

  beforeEach(() => {
    vi.stubEnv('SMM_STORE_DATA_AT', '/tmp');
    vi.stubEnv('OWNER_REPO_GIT_PROVIDER', 'github');
    vi.stubEnv('OWNER_REPO_GITHUB_TOKEN', 'fake-token');
    vi.stubEnv('OWNER_REPO_GIT_REPOSITORY_PATH', '/tmp/repo');

    fetchCommits = vi.fn<FetchCommits>().mockResolvedValue([
      {
        hash: 'abc123',
        author: 'Alice',
        email: 'alice@example.com',
        subject: 'Add feature',
        msg: 'Add feature',
        timestamp: '2025-01-01T00:00:00Z',
      },
    ]);

    const configuration = new EnvironmentConfiguration({
      storeData: '/tmp',
      gitProvider: 'github',
      gitRepositoryLocation: '/tmp/repo',
    });
    const gitRepository = GitFactory.create(configuration, new Logger('CodeTest', 'CRITICAL'));
    vi.spyOn(gitRepository, 'fetchCommits').mockImplementation(fetchCommits);
    vi.spyOn(GitFactory, 'create').mockReturnValue(gitRepository);

    listFilesSpy = vi.spyOn(BigOService.prototype, 'listFiles').mockResolvedValue([
      {
        filePath: 'src/index.ts',
        fileName: 'index.ts',
        classification: 'O(n)',
        score: 10,
        needsHelp: false,
      },
    ]);

    analyzeFileSpy = vi.spyOn(BigOService.prototype, 'analyzeFile').mockResolvedValue({
      filePath: 'src/index.ts',
      fileName: 'index.ts',
      classification: 'O(n)',
      score: 10,
      needsHelp: false,
      content: 'const a = 1;',
      lines: [],
    });

    pairingIndexSpy = vi.fn<PairingIndex>().mockResolvedValue({
      pairingIndexPercentage: 30,
      totalAnalyzedCommits: 10,
      pairedCommits: 3,
      topPairings: [],
      latestPairedCommits: [],
    });

    vi.spyOn(PairingService.prototype, 'getPairingIndex').mockImplementation(pairingIndexSpy);

    fetchCodeMaat = vi.fn<CodeMaatFetch>().mockReturnValue({
      repository: '/tmp/repo',
      outputDirectory: '/tmp/out',
      stdout: 'ok',
    });

    vi.spyOn(CodemaatFactory, 'createWriteRepository').mockReturnValue({
      fetch: fetchCodeMaat,
      persistFetchedMetrics: vi.fn().mockResolvedValue({ persisted: true, records: 0 }),
    });

    vi.spyOn(CodemaatFactory, 'create').mockReturnValue(createCodeMetricsRepository());

    getCodeChurnSpy = vi.spyOn(CodemaatService.prototype, 'getCodeChurn').mockResolvedValue({
      data: [{ date: '2025-01-01', commits: 2, added: 10, deleted: 4 }],
    });

    getAuthorChurnSpy = vi
      .spyOn(CodemaatService.prototype, 'getAuthorChurn')
      .mockResolvedValue([{ author: 'Alice', added: 10, deleted: 4, commits: 2 }]);

    getFileCouplingSpy = vi
      .spyOn(CodemaatService.prototype, 'getFileCoupling')
      .mockResolvedValue([{ entity: 'a', coupled: 'b', degree: 40, averageRevs: 1 }]);

    getEntityEffortSpy = vi.spyOn(CodemaatService.prototype, 'getEntityEffort').mockResolvedValue([
      {
        entity: 'src/index.ts',
        'total-revs': 3,
      },
    ]);

    getEntityOwnershipSpy = vi
      .spyOn(CodemaatService.prototype, 'getEntityOwnership')
      .mockResolvedValue([
        {
          entity: 'src/index.ts',
          author: 'Alice',
          added: 10,
          deleted: 2,
        },
      ]);

    detectTestSmellsSpy = vi
      .spyOn(TestSmellsService.prototype, 'detectTestSmells')
      .mockResolvedValue(
        buildDetectionReport({
          detectorId: 'code-test-smells',
          namespace: 'code',
          total: 1,
          matched: [
            {
              item: {
                filePath: 'src/app.spec.ts',
                language: 'typescript',
                framework: 'jest',
                suiteName: 'App',
                testName: 'works',
                startLine: 1,
                endLine: 4,
                smells: [
                  {
                    name: 'AssertionRoulette',
                    startLine: 2,
                    startColumn: 3,
                    endLine: 2,
                    endColumn: 20,
                  },
                ],
              },
              evidence: { description: 'works has AssertionRoulette' },
            },
          ],
          unmatched: [],
          summary: {
            filesAnalyzed: 1,
            failedFiles: 0,
            testsAnalyzed: 1,
            testsWithSmells: 1,
            smellCount: 1,
            smellsPerTest: 1,
            smellCounts: { AssertionRoulette: 1, UnknownTest: 0 },
            topSmell: 'AssertionRoulette',
          },
        })
      );

    detectOneToOneTestFilesSpy = vi
      .spyOn(OneToOneTestFilesService.prototype, 'detectOneToOneTestFiles')
      .mockResolvedValue(
        buildDetectionReport({
          detectorId: 'code-one-to-one-test-files',
          namespace: 'code',
          total: 2,
          matched: [
            {
              item: {
                productionFile: 'src/cart.ts',
                testFiles: ['src/cart.test.ts'],
                testFileCount: 1,
                isOneToOne: true,
              },
              evidence: {
                description: 'src/cart.ts is tested by exactly one test file: src/cart.test.ts',
              },
            },
          ],
          unmatched: [
            {
              productionFile: 'src/pricing.ts',
              testFiles: [],
              testFileCount: 0,
              isOneToOne: false,
            },
          ],
          summary: {
            totalProductionFiles: 2,
            totalTestFiles: 1,
            oneToOnePairs: 1,
            oneToOnePercent: 50,
            productionFilesWithoutTests: 1,
            productionFilesWithMultipleTests: 0,
            orphanTestFileCount: 0,
            orphanTestFiles: [],
            testFilesPerProductionFile: 0.5,
          },
        })
      );

    aromaDrRunSpy = vi
      .spyOn(AromaDrLocalAnalysis.prototype, 'run')
      .mockResolvedValue({ hostUrl: 'http://localhost:3999' });

    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    program = commands();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('code detect test-smells', () => {
    it('passes language, framework and refresh filters to the service', async () => {
      await program.parseAsync(
        [
          'code',
          'detect',
          'test-smells',
          '--language',
          'typescript',
          '--framework',
          'jest',
          '--include',
          'src/**',
          '--ignore',
          '**/legacy/**',
          '--limit',
          '25',
          '--refresh',
        ],
        { from: 'user' }
      );

      expect(detectTestSmellsSpy).toHaveBeenCalledWith({
        language: 'typescript',
        framework: 'jest',
        includePatterns: 'src/**',
        ignorePatterns: '**/legacy/**',
        limit: 25,
        refresh: true,
      });
    });

    it('rejects an unsupported language', async () => {
      vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null) => {
        throw new Error(`process.exit(${code ?? 0})`);
      });

      await expect(
        program.parseAsync(['code', 'detect', 'test-smells', '--language', 'ruby'], {
          from: 'user',
        })
      ).rejects.toThrow('process.exit(1)');
    });
  });

  describe('code detect one-to-one-test-files', () => {
    it('passes include and ignore filters to the service and prints JSON', async () => {
      await program.parseAsync(
        [
          'code',
          'detect',
          'one-to-one-test-files',
          '--include',
          'src/**',
          '--ignore',
          '**/legacy/**',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(detectOneToOneTestFilesSpy).toHaveBeenCalledWith({
        includePatterns: 'src/**',
        ignorePatterns: '**/legacy/**',
      });
      expect(getOutput()).toContain('"detectorId": "code-one-to-one-test-files"');
      expect(getOutput()).toContain('"matchPercent": 50');
      expect(getOutput()).toContain('"productionFile": "src/cart.ts"');
    });

    it('prints a readable text report', async () => {
      await program.parseAsync(['code', 'detect', 'one-to-one-test-files'], { from: 'user' });

      const output = getOutput();
      expect(output).toContain('1:1 Test File Mapping:');
      expect(output).toContain('Production files: 2');
      expect(output).toContain('1:1 proportion: 50.00%');
      expect(output).toContain('src/cart.ts -> src/cart.test.ts');
      expect(output).toContain('src/pricing.ts: no test files');
    });
  });

  describe('code test-smells run', () => {
    it('starts the container and runs detection against the resolved URL', async () => {
      await program.parseAsync(
        [
          'code',
          'test-smells',
          'run',
          '--container-name',
          'my-aromadr',
          '--container-image',
          'aromadr:custom',
          '--port',
          '3999',
          '--language',
          'typescript',
        ],
        { from: 'user' }
      );

      expect(aromaDrRunSpy).toHaveBeenCalledWith({
        containerName: 'my-aromadr',
        containerImage: 'aromadr:custom',
        hostPort: '3999',
      });
      expect(detectTestSmellsSpy).toHaveBeenCalledWith({
        language: 'typescript',
        framework: undefined,
        includePatterns: undefined,
        ignorePatterns: undefined,
        limit: 500,
        refresh: true,
      });
    });
  });

  describe('code big-o', () => {
    it('passes list filters to BigOService.listFiles', async () => {
      await program.parseAsync(
        [
          'code',
          'big-o',
          '--search',
          'src',
          '--ignore-files',
          '*.test.ts,*.spec.ts',
          '--include-only',
          'apps/cli/**',
          '--limit',
          '123',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(listFilesSpy).toHaveBeenCalledWith({
        search: 'src',
        ignorePatterns: '*.test.ts,*.spec.ts',
        includePatterns: 'apps/cli/**',
        limit: 123,
      });
      expect(analyzeFileSpy).not.toHaveBeenCalled();
    });

    it('uses analyzeFile when --file is provided', async () => {
      await program.parseAsync(
        ['code', 'big-o', '--file', 'apps/cli/src/commands/code.ts', '--output', 'json'],
        { from: 'user' }
      );

      expect(analyzeFileSpy).toHaveBeenCalledWith('apps/cli/src/commands/code.ts');
      expect(listFilesSpy).not.toHaveBeenCalled();
    });
  });

  describe('code summary', () => {
    it('passes date filters to pairingService.getPairingIndex', async () => {
      await program.parseAsync(
        [
          'code',
          'summary',
          '--start-date',
          '2025-01-01',
          '--end-date',
          '2025-01-31',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(pairingIndexSpy).toHaveBeenCalledWith({
        startDate: '2025-01-01',
        endDate: '2025-01-31',
      });
    });

    it('prints the summary as CSV rows', async () => {
      pairingIndexSpy.mockResolvedValueOnce({
        pairingIndexPercentage: 42.5,
        totalAnalyzedCommits: 10,
        pairedCommits: 4,
        topPairings: [{ author: 'Alice', coAuthor: 'Bob', pairedCommits: 3 }],
        latestPairedCommits: [
          {
            hash: 'abcdef123456',
            author: 'Alice',
            coAuthors: ['Bob', 'Cara'],
            timestamp: '2025-01-02T00:00:00.000Z',
            subject: 'Pair work',
          },
        ],
      });

      await program.parseAsync(['code', 'summary', '--output', 'csv'], { from: 'user' });

      const output = getOutput();
      expect(output).toContain('pairing,pairing_index_percentage,42.5');
      expect(output).toContain('pairing,total_analyzed_commits,10');
      expect(output).toContain('pairing,paired_commits,4');
      expect(output).toContain('top_pair,Alice + Bob,3');
      expect(output).toContain('latest_paired_commit,abcdef12:Pair work,Alice|Bob|Cara');
    });

    it('prints the summary as text including pairings and paired commits', async () => {
      pairingIndexSpy.mockResolvedValueOnce({
        pairingIndexPercentage: 42.5,
        totalAnalyzedCommits: 10,
        pairedCommits: 4,
        topPairings: [{ author: 'Alice', coAuthor: 'Bob', pairedCommits: 3 }],
        latestPairedCommits: [
          {
            hash: 'abcdef123456',
            author: 'Alice',
            coAuthors: ['Bob', 'Cara'],
            timestamp: '2025-01-02T00:00:00.000Z',
            subject: 'Pair work',
          },
        ],
      });

      await program.parseAsync(['code', 'summary'], { from: 'user' });

      const output = getOutput();
      expect(output).toContain('Code Summary');
      expect(output).toContain('Pairing Index: 42.5%');
      expect(output).toContain('Total Commits: 10');
      expect(output).toContain('Paired Commits: 4');
      expect(output).toContain('Who paired the most with whom:');
      expect(output).toContain('- Alice + Bob: 3');
      expect(output).toContain('Latest 20 paired commits:');
      expect(output).toContain('- abcdef12 2025-01-02T00:00:00.000Z');
      expect(output).toContain('Author: Alice');
      expect(output).toContain('Co-authors: Bob, Cara');
      expect(output).toContain('Subject: Pair work');
      expect(output).toContain('Summary generated');
    });
  });

  describe('code fetch-commits', () => {
    it('passes fetch-commits filters to the git fetch repository', async () => {
      await program.parseAsync(
        [
          'code',
          'fetch-commits',
          '--start-date',
          '2025-01-01',
          '--end-date',
          '2025-01-31',
          '--authors',
          'Alice, Bob',
          '--force',
          '--buffer',
          '200',
        ],
        { from: 'user' }
      );

      expect(fetchCommits).toHaveBeenCalledWith({
        startDate: '2025-01-01',
        endDate: '2025-01-31',
        selectedAuthors: ['Alice', 'Bob'],
        forceRefresh: true,
        maxBuffer: 200,
      });
    });

    it('omits selectedAuthors when --authors is not provided', async () => {
      await program.parseAsync(
        [
          'code',
          'fetch-commits',
          '--start-date',
          '2025-01-01',
          '--end-date',
          '2025-01-31',
          '--buffer',
          '50',
        ],
        { from: 'user' }
      );

      expect(fetchCommits).toHaveBeenCalledWith({
        startDate: '2025-01-01',
        endDate: '2025-01-31',
        selectedAuthors: undefined,
        forceRefresh: undefined,
        maxBuffer: 50,
      });
    });
  });

  describe('code codemaat-fetch', () => {
    it('passes group-depth to codemaat fetch repository', async () => {
      await program.parseAsync(
        [
          'code',
          'codemaat-fetch',
          '--start-date',
          '2025-01-01',
          '--end-date',
          '2025-01-31',
          '--group-depth',
          '4',
          '--min-revs',
          '7',
          '--min-shared-revs',
          '9',
          '--min-coupling',
          '33',
        ],
        { from: 'user' }
      );

      expect(fetchCodeMaat).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: '2025-01-01',
          endDate: '2025-01-31',
          groupDepth: 4,
          minRevs: 7,
          minSharedRevs: 9,
          minCoupling: 33,
        })
      );
    });

    it('uses the default coupling thresholds when they are omitted', async () => {
      await program.parseAsync(
        ['code', 'codemaat-fetch', '--start-date', '2025-01-01', '--end-date', '2025-01-31'],
        { from: 'user' }
      );

      expect(fetchCodeMaat).toHaveBeenCalledWith(
        expect.objectContaining({
          minRevs: 5,
          minSharedRevs: 5,
          minCoupling: 30,
        })
      );
    });
  });

  describe('code churn', () => {
    it('passes date filters to CodemaatService.getCodeChurn', async () => {
      await program.parseAsync(
        [
          'code',
          'churn',
          '--start-date',
          '2025-02-01',
          '--end-date',
          '2025-02-28',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(getCodeChurnSpy).toHaveBeenCalledWith({
        startDate: '2025-02-01',
        endDate: '2025-02-28',
      });
    });

    it('calls getAuthorChurn when --authors is provided', async () => {
      await program.parseAsync(
        [
          'code',
          'churn',
          '--start-date',
          '2025-02-01',
          '--end-date',
          '2025-02-28',
          '--authors',
          'Alice,Bob',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(getAuthorChurnSpy).toHaveBeenCalledWith({
        startDate: '2025-02-01',
        endDate: '2025-02-28',
        authors: ['Alice', 'Bob'],
      });
      expect(getCodeChurnSpy).not.toHaveBeenCalled();
    });
  });

  describe('code coupling', () => {
    it('calls CodemaatService.getFileCoupling with command filters', async () => {
      await program.parseAsync(
        [
          'code',
          'coupling',
          '--start-date',
          '2025-03-01',
          '--end-date',
          '2025-03-31',
          '--min-coupling',
          '0.7',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(getFileCouplingSpy).toHaveBeenCalledWith({
        ignorePatterns: undefined,
        startDate: '2025-03-01',
        endDate: '2025-03-31',
        minCoupling: 0.7,
      });
    });
  });

  describe('code entity-churn', () => {
    it('passes date filters to CodemaatService.getCodeChurn', async () => {
      await program.parseAsync(
        [
          'code',
          'entity-churn',
          '--start-date',
          '2025-04-01',
          '--end-date',
          '2025-04-30',
          '--top',
          '15',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(getCodeChurnSpy).toHaveBeenCalledWith({
        startDate: '2025-04-01',
        endDate: '2025-04-30',
      });
    });
  });

  describe('code entity-effort', () => {
    it('passes top to CodemaatService.getEntityEffort', async () => {
      await program.parseAsync(
        [
          'code',
          'entity-effort',
          '--top',
          '25',
          '--start-date',
          '2025-05-01',
          '--end-date',
          '2025-05-31',
        ],
        { from: 'user' }
      );

      expect(getEntityEffortSpy).toHaveBeenCalledWith({ top: 25 });
    });
  });

  describe('code entity-ownership', () => {
    it('calls CodemaatService.getEntityOwnership with expected defaults', async () => {
      await program.parseAsync(
        [
          'code',
          'entity-ownership',
          '--start-date',
          '2025-06-01',
          '--end-date',
          '2025-06-30',
          '--entity',
          'src/index.ts',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(getEntityOwnershipSpy).toHaveBeenCalledWith({
        authors: undefined,
        top: 100,
      });
    });
  });

  describe('code pairing-index', () => {
    it('passes date filters to pairingService.getPairingIndex', async () => {
      await program.parseAsync(
        [
          'code',
          'pairing-index',
          '--start-date',
          '2025-07-01',
          '--end-date',
          '2025-07-31',
          '--min-shared',
          '5',
          '--output',
          'json',
        ],
        { from: 'user' }
      );

      expect(pairingIndexSpy).toHaveBeenCalledWith({
        startDate: '2025-07-01',
        endDate: '2025-07-31',
        minShared: 5,
      });
    });
  });
});
