import { describe, expect, it, vi } from 'vitest';
import {
  BigOService,
  EnvironmentConfiguration,
  PairingService,
  type CodeMetricsRepository,
} from '@smmachine/core';
import type { PairingIndexResult } from '@smmachine/core/domain-types';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';
import { Logger } from '@smmachine/utils';
import { CodeController } from '../src/controllers/code.controller';
import { createEmptyPairingCommitsRepository } from './helpers/empty-pairing-commits-repository';
import { createEntityOwnershipMock } from './helpers/entity-ownership-mock';

class MockBigOService extends BigOService {
  listFiles = vi.fn<BigOService['listFiles']>();
  analyzeFile = vi.fn<BigOService['analyzeFile']>();

  constructor() {
    super(new EnvironmentConfiguration());
  }
}

describe('CodeController', () => {
  function createController() {
    const pairingService = new PairingService(
      createEmptyPairingCommitsRepository(),
      new TimeZoneProvider('UTC'),
      new Logger('test')
    );
    const getPairingIndex =
      vi.fn<
        (
          options?: Parameters<PairingService['getPairingIndex']>[0]
        ) => Promise<PairingIndexResult | null>
      >();
    Reflect.set(pairingService, 'getPairingIndex', getPairingIndex);
    const entityOwnership = createEntityOwnershipMock();
    const codemaat = {
      getCodeChurn: vi.fn<CodeMetricsRepository['getCodeChurn']>(),
      getCodeChurnHistory: vi.fn<CodeMetricsRepository['getCodeChurnHistory']>(),
      getAuthorChurn: vi.fn<CodeMetricsRepository['getAuthorChurn']>(),
      getFileCoupling: vi.fn<CodeMetricsRepository['getFileCoupling']>(),
      getFileCouplingHistory: vi.fn<CodeMetricsRepository['getFileCouplingHistory']>(),
      getLayeredCoupling: vi.fn<CodeMetricsRepository['getLayeredCoupling']>(),
      getLayeredCouplingHistory: vi.fn<CodeMetricsRepository['getLayeredCouplingHistory']>(),
      getEntityChurn: vi.fn<CodeMetricsRepository['getEntityChurn']>(),
      getEntityChurnHistory: vi.fn<CodeMetricsRepository['getEntityChurnHistory']>(),
      getEntityEffort: vi.fn<CodeMetricsRepository['getEntityEffort']>(),
      getEntityEffortHistory: vi.fn<CodeMetricsRepository['getEntityEffortHistory']>(),
      getEntityOwnership: entityOwnership.fn,
      getEntityOwnershipHistory: vi.fn<CodeMetricsRepository['getEntityOwnershipHistory']>(),
    } satisfies CodeMetricsRepository;
    const bigOService = new MockBigOService();
    const controller = new CodeController(pairingService, codemaat, bigOService);

    return {
      controller,
      codemaat,
      bigOService,
      getPairingIndex,
      getEntityOwnership: entityOwnership.mock,
    };
  }

  describe('pairingIndex', () => {
    it('maps a full pairing result to the response shape', async () => {
      const { controller, getPairingIndex } = createController();
      getPairingIndex.mockResolvedValue({
        pairingIndexPercentage: 42.5,
        totalAnalyzedCommits: 100,
        pairedCommits: 30,
        topPairings: [{ author: 'alice', coAuthor: 'bob', pairedCommits: 5 }],
        latestPairedCommits: [
          {
            hash: 'abc123',
            author: 'alice',
            coAuthors: ['bob'],
            timestamp: '2026-01-01T00:00:00Z',
            subject: 'fix things',
          },
        ],
      });

      const result = await controller.pairingIndex('2026-01-01', '2026-06-01', 'alice,bob');

      expect(getPairingIndex).toHaveBeenCalledWith({
        startDate: '2026-01-01',
        endDate: '2026-06-01',
        includeAuthors: 'alice,bob',
      });
      expect(result).toEqual({
        pairing_index_percentage: 42.5,
        total_analyzed_commits: 100,
        paired_commits: 30,
        top_pairs: [{ author: 'alice', co_author: 'bob', paired_commits: 5 }],
        latest_paired_commits: [
          {
            hash: 'abc123',
            author: 'alice',
            co_authors: ['bob'],
            timestamp: '2026-01-01T00:00:00Z',
            subject: 'fix things',
          },
        ],
      });
    });

    it('falls back to defaults when pairing result is nullish', async () => {
      const { controller, getPairingIndex } = createController();
      getPairingIndex.mockResolvedValue(null);

      const result = await controller.pairingIndex();

      expect(result).toEqual({
        pairing_index_percentage: 0,
        total_analyzed_commits: 0,
        paired_commits: 0,
        top_pairs: [],
        latest_paired_commits: [],
      });
    });
  });

  describe('codeChurn', () => {
    it('fetches raw churn and projects to the requested value series', async () => {
      const { controller, codemaat } = createController();
      const coreData = [{ date: '2026-01-01', added: 7, deleted: 3, commits: 2 }];
      codemaat.getCodeChurn.mockResolvedValue({ data: coreData });

      const result = await controller.codeChurn('2026-01-01', '2026-06-01', 'added');

      expect(codemaat.getCodeChurn).toHaveBeenCalledWith({
        startDate: '2026-01-01',
        endDate: '2026-06-01',
      });
      expect(result).toEqual([{ date: '2026-01-01', type: 'added', value: 7 }]);
    });

    it('defaults to total (added + deleted) when type_churn is absent', async () => {
      const { controller, codemaat } = createController();
      const coreData = [{ date: '2026-01-01', added: 7, deleted: 3, commits: 2 }];
      codemaat.getCodeChurn.mockResolvedValue({ data: coreData });

      const result = await controller.codeChurn('2026-01-01', '2026-06-01', undefined);

      expect(codemaat.getCodeChurn).toHaveBeenCalledWith({
        startDate: '2026-01-01',
        endDate: '2026-06-01',
      });
      expect(result).toEqual([{ date: '2026-01-01', type: 'total', value: 10 }]);
    });

    it('does not emit null/NaN values for real dashboard requests (regression)', async () => {
      const { controller, codemaat } = createController();
      const coreData = [{ date: '2026-01-04', added: 100, deleted: 20, commits: 5 }];
      codemaat.getCodeChurn.mockResolvedValue({ data: coreData });

      const result = await controller.codeChurn('2026-01-01', '2026-01-31', 'added');

      expect(result[0]?.value).toBe(100);
      expect(Number.isNaN(result[0]?.value)).toBe(false);
      expect(JSON.stringify(result[0])).toContain('"value":100');
    });
  });

  describe('codeChurnHistory', () => {
    it('forwards query params and returns timestamped history entries', async () => {
      const { controller, codemaat } = createController();
      const history = [{ fetchedAt: '2026-07-13T12:00:00.000Z', data: { data: [] } }];
      codemaat.getCodeChurnHistory.mockResolvedValue(history);

      const result = await controller.codeChurnHistory('2026-01-01', '2026-06-01');

      expect(codemaat.getCodeChurnHistory).toHaveBeenCalledWith({
        startDate: '2026-01-01',
        endDate: '2026-06-01',
      });
      expect(result).toBe(history);
    });
  });

  describe('coupling', () => {
    it('forwards query params with sortBy hardcoded to degree', async () => {
      const { controller, codemaat } = createController();
      const coupling = [{ entity: 'a.ts', coupled: 'b.ts', degree: 80, averageRevs: 3 }];
      codemaat.getFileCoupling.mockResolvedValue(coupling);

      const result = await controller.coupling('ignored.ts', 'included.ts', '5');

      expect(codemaat.getFileCoupling).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
        sortBy: 'degree',
      });
      expect(result).toBe(coupling);
    });
  });

  describe('couplingHistory', () => {
    it('forwards query params with sortBy hardcoded to degree', async () => {
      const { controller, codemaat } = createController();
      const history = [{ fetchedAt: '2026-07-13T12:00:00.000Z', data: [] }];
      codemaat.getFileCouplingHistory.mockResolvedValue(history);

      const result = await controller.couplingHistory('ignored.ts', 'included.ts', '5');

      expect(codemaat.getFileCouplingHistory).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
        sortBy: 'degree',
      });
      expect(result).toBe(history);
    });
  });

  describe('layeredCoupling', () => {
    it('forwards query params with sortBy hardcoded to degree', async () => {
      const { controller, codemaat } = createController();
      const coupling = [{ entity: 'layer-a', coupled: 'layer-b', degree: 80, averageRevs: 3 }];
      codemaat.getLayeredCoupling.mockResolvedValue(coupling);

      const result = await controller.layeredCoupling('ignored.ts', 'included.ts', '5');

      expect(codemaat.getLayeredCoupling).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
        sortBy: 'degree',
      });
      expect(result).toBe(coupling);
    });
  });

  describe('layeredCouplingHistory', () => {
    it('forwards query params with sortBy hardcoded to degree', async () => {
      const { controller, codemaat } = createController();
      const history = [{ fetchedAt: '2026-07-13T12:00:00.000Z', data: [] }];
      codemaat.getLayeredCouplingHistory.mockResolvedValue(history);

      const result = await controller.layeredCouplingHistory('ignored.ts', 'included.ts', '5');

      expect(codemaat.getLayeredCouplingHistory).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
        sortBy: 'degree',
      });
      expect(result).toBe(history);
    });
  });

  describe('entityChurn', () => {
    it('forwards query params to getEntityChurn', async () => {
      const { controller, codemaat } = createController();
      const churn = [{ entity: 'a.ts', added: 10, deleted: 2, commits: 3 }];
      codemaat.getEntityChurn.mockResolvedValue(churn);

      const result = await controller.entityChurn('ignored.ts', 'included.ts', '5');

      expect(codemaat.getEntityChurn).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
      });
      expect(result).toBe(churn);
    });
  });

  describe('entityChurnHistory', () => {
    it('forwards query params to getEntityChurnHistory', async () => {
      const { controller, codemaat } = createController();
      const history = [{ fetchedAt: '2026-07-13T12:00:00.000Z', data: [] }];
      codemaat.getEntityChurnHistory.mockResolvedValue(history);

      const result = await controller.entityChurnHistory('ignored.ts', 'included.ts', '5');

      expect(codemaat.getEntityChurnHistory).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
      });
      expect(result).toBe(history);
    });
  });

  describe('entityEffort', () => {
    it('forwards query params to getEntityEffort', async () => {
      const { controller, codemaat } = createController();
      const effort = [{ entity: 'a.ts', 'total-revs': 12 }];
      codemaat.getEntityEffort.mockResolvedValue(effort);

      const result = await controller.entityEffort('ignored.ts', 'included.ts', '5');

      expect(codemaat.getEntityEffort).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
      });
      expect(result).toBe(effort);
    });
  });

  describe('entityEffortHistory', () => {
    it('forwards query params to getEntityEffortHistory', async () => {
      const { controller, codemaat } = createController();
      const history = [{ fetchedAt: '2026-07-13T12:00:00.000Z', data: [] }];
      codemaat.getEntityEffortHistory.mockResolvedValue(history);

      const result = await controller.entityEffortHistory('ignored.ts', 'included.ts', '5');

      expect(codemaat.getEntityEffortHistory).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        top: '5',
      });
      expect(result).toBe(history);
    });
  });

  describe('entityOwnership', () => {
    it('forwards query params to getEntityOwnership', async () => {
      const { controller, getEntityOwnership } = createController();
      const ownership = [{ entity: 'a.ts', author: 'alice', added: 10, deleted: 2 }];
      getEntityOwnership.mockResolvedValue(ownership);

      const result = await controller.entityOwnership(
        'ignored.ts',
        'included.ts',
        'alice,bob',
        '5'
      );

      expect(getEntityOwnership).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        authors: 'alice,bob',
        top: '5',
      });
      expect(result).toBe(ownership);
    });
  });

  describe('entityOwnershipHistory', () => {
    it('forwards query params to getEntityOwnershipHistory', async () => {
      const { controller, codemaat } = createController();
      const history = [{ fetchedAt: '2026-07-13T12:00:00.000Z', data: [] }];
      codemaat.getEntityOwnershipHistory.mockResolvedValue(history);

      const result = await controller.entityOwnershipHistory(
        'ignored.ts',
        'included.ts',
        'alice,bob',
        '5'
      );

      expect(codemaat.getEntityOwnershipHistory).toHaveBeenCalledWith({
        ignorePatterns: 'ignored.ts',
        includePatterns: 'included.ts',
        authors: 'alice,bob',
        top: '5',
      });
      expect(result).toBe(history);
    });
  });

  describe('codeAuthors', () => {
    it('calls getEntityOwnership with select authors and no query params', async () => {
      const { controller, getEntityOwnership } = createController();
      const authors = ['alice', 'bob'];
      getEntityOwnership.mockResolvedValue(authors);

      const result = await controller.codeAuthors();

      expect(getEntityOwnership).toHaveBeenCalledWith({ select: 'authors' });
      expect(result).toBe(authors);
    });
  });

  describe('bigOFiles', () => {
    it('forwards search and limit to the Big O service', async () => {
      const { controller, bigOService } = createController();
      const files: Awaited<ReturnType<BigOService['listFiles']>> = [
        {
          filePath: 'src/index.ts',
          fileName: 'index.ts',
          classification: 'O(n)',
          score: 38,
          needsHelp: false,
        },
      ];
      bigOService.listFiles.mockResolvedValue(files);

      const result = await controller.bigOFiles('src', '25', '*.test.ts', 'src/**');

      expect(bigOService.listFiles).toHaveBeenCalledWith({
        search: 'src',
        ignorePatterns: '*.test.ts',
        includePatterns: 'src/**',
        limit: 25,
      });
      expect(result).toBe(files);
    });
  });

  describe('bigOFile', () => {
    it('returns line-level analysis for a file', async () => {
      const { controller, bigOService } = createController();
      const analysis: Awaited<ReturnType<BigOService['analyzeFile']>> = {
        filePath: 'src/index.ts',
        fileName: 'index.ts',
        classification: 'O(n)',
        score: 38,
        needsHelp: false,
        content: 'for (const item of items) {}',
        lines: [
          {
            lineNumber: 1,
            content: 'for (const item of items) {}',
            classification: 'O(n)',
            reason: 'linear iteration',
          },
        ],
      };
      bigOService.analyzeFile.mockResolvedValue(analysis);

      const result = await controller.bigOFile('src/index.ts');

      expect(bigOService.analyzeFile).toHaveBeenCalledWith('src/index.ts');
      expect(result).toBe(analysis);
    });
  });
});
