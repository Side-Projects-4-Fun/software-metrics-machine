import { describe, it, expect, vi } from 'vitest';
import {
  BigOService,
  EnvironmentConfiguration,
  PairingService,
  SonarqubeRepository,
  type CodeMetricsRepository,
  type SonarqubeComponentMeasure,
  type SonarqubeComponentTreeMeasure,
  type TimestampedStore,
} from '@smmachine/core';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';
import { Logger } from '@smmachine/utils';
import { CodeEvaluationController } from '../src/controllers/code-evaluation.controller';
import { createEmptyRepository } from './helpers/empty-repository';
import { createEmptyPairingCommitsRepository } from './helpers/empty-pairing-commits-repository';
import { createEntityOwnershipMock } from './helpers/entity-ownership-mock';

class MockPairingService extends PairingService {
  getPairingIndex = vi.fn<PairingService['getPairingIndex']>().mockResolvedValue({
    pairingIndexPercentage: 50,
    totalAnalyzedCommits: 10,
    pairedCommits: 5,
    topPairings: [{ author: 'alice', coAuthor: 'bob', pairedCommits: 5 }],
    latestPairedCommits: [],
  });

  constructor() {
    super(createEmptyPairingCommitsRepository(), new TimeZoneProvider('UTC'), new Logger('test'));
  }
}

class MockBigOService extends BigOService {
  listFiles = vi.fn<BigOService['listFiles']>().mockResolvedValue([]);
  analyzeFile = vi.fn<BigOService['analyzeFile']>();

  constructor() {
    super(new EnvironmentConfiguration());
  }
}

class MockSonarqubeRepository extends SonarqubeRepository {
  loadComponentTree = vi.fn<SonarqubeRepository['loadComponentTree']>().mockResolvedValue([]);

  constructor() {
    super(
      createEmptyRepository<TimestampedStore<SonarqubeComponentMeasure>>(),
      createEmptyRepository<TimestampedStore<SonarqubeComponentTreeMeasure[]>>()
    );
  }
}

function makeEmptyController() {
  const entityOwnership = createEntityOwnershipMock();
  entityOwnership.mock.mockResolvedValue([]);
  const mockCodemaat = {
    getEntityChurn: vi.fn<CodeMetricsRepository['getEntityChurn']>().mockResolvedValue([]),
    getFileCoupling: vi.fn<CodeMetricsRepository['getFileCoupling']>().mockResolvedValue([]),
    getEntityEffort: vi.fn<CodeMetricsRepository['getEntityEffort']>().mockResolvedValue([]),
    getCodeChurn: vi.fn<CodeMetricsRepository['getCodeChurn']>().mockResolvedValue({ data: [] }),
    getEntityOwnership: entityOwnership.fn,
    getCodeChurnHistory: vi
      .fn<CodeMetricsRepository['getCodeChurnHistory']>()
      .mockResolvedValue([]),
    getAuthorChurn: vi.fn<CodeMetricsRepository['getAuthorChurn']>().mockResolvedValue([]),
    getFileCouplingHistory: vi
      .fn<CodeMetricsRepository['getFileCouplingHistory']>()
      .mockResolvedValue([]),
    getLayeredCoupling: vi.fn<CodeMetricsRepository['getLayeredCoupling']>().mockResolvedValue([]),
    getLayeredCouplingHistory: vi
      .fn<CodeMetricsRepository['getLayeredCouplingHistory']>()
      .mockResolvedValue([]),
    getEntityChurnHistory: vi
      .fn<CodeMetricsRepository['getEntityChurnHistory']>()
      .mockResolvedValue([]),
    getEntityEffortHistory: vi
      .fn<CodeMetricsRepository['getEntityEffortHistory']>()
      .mockResolvedValue([]),
    getEntityOwnershipHistory: vi
      .fn<CodeMetricsRepository['getEntityOwnershipHistory']>()
      .mockResolvedValue([]),
  } satisfies CodeMetricsRepository;

  const mockPairingService = new MockPairingService();
  const mockBigOService = new MockBigOService();
  const mockSonarqubeRepository = new MockSonarqubeRepository();

  const controller = new CodeEvaluationController(
    mockPairingService,
    mockCodemaat,
    mockBigOService,
    mockSonarqubeRepository
  );

  return {
    controller,
    mockCodemaat,
    mockPairingService,
    mockBigOService,
    mockSonarqubeRepository,
  };
}

describe('CodeEvaluationController', () => {
  describe('evaluate', () => {
    it('returns evaluation with signals and summary', async () => {
      const { controller } = makeEmptyController();
      const result = await controller.evaluate();

      expect(result).toBeDefined();
      expect(result.generatedAt).toBeDefined();
      expect(Array.isArray(result.signals)).toBe(true);
      expect(result.summary).toBeDefined();
      expect(typeof result.summary.totalChurn).toBe('number');
      expect(typeof result.summary.avgPairingIndex).toBe('number');
    });

    it('passes date filters to codemaat', async () => {
      const { controller, mockCodemaat } = makeEmptyController();

      await controller.evaluate('2025-01-01', '2025-01-31');

      expect(mockCodemaat.getCodeChurn).toHaveBeenCalledWith({
        startDate: '2025-01-01',
        endDate: '2025-01-31',
      });
    });

    it('passes ignore_files and include_only to codemaat methods', async () => {
      const { controller, mockCodemaat } = makeEmptyController();

      await controller.evaluate(undefined, undefined, '*.test.ts', 'src/**');

      expect(mockCodemaat.getEntityChurn).toHaveBeenCalledWith(
        expect.objectContaining({
          ignorePatterns: '*.test.ts',
          includePatterns: 'src/**',
        })
      );
    });

    it('passes top limit to codemaat', async () => {
      const { controller, mockCodemaat } = makeEmptyController();

      await controller.evaluate(undefined, undefined, undefined, undefined, 20);

      expect(mockCodemaat.getEntityChurn).toHaveBeenCalledWith(
        expect.objectContaining({ top: 20 })
      );
    });

    it('handles SonarQube failure gracefully', async () => {
      const { controller, mockSonarqubeRepository } = makeEmptyController();
      mockSonarqubeRepository.loadComponentTree.mockRejectedValue(
        new Error('SonarQube unavailable')
      );

      const result = await controller.evaluate();

      expect(result).toBeDefined();
      expect(result.signals.length).toBeGreaterThan(0);
    });

    it('reads the cached SonarQube component tree from the repository', async () => {
      const { controller, mockSonarqubeRepository } = makeEmptyController();

      await controller.evaluate();

      expect(mockSonarqubeRepository.loadComponentTree).toHaveBeenCalledWith({
        remove_folders: true,
      });
    });

    it('computes CRAP metrics from cached SonarQube component data', async () => {
      const { controller, mockSonarqubeRepository } = makeEmptyController();
      mockSonarqubeRepository.loadComponentTree.mockResolvedValue([
        {
          key: 'src/a.ts',
          name: 'src/a.ts',
          type: 'FIL',
          qualifier: 'FIL',
          measures: [
            {
              key: 'complexity',
              name: 'complexity',
              metric: 'complexity',
              value: '10',
              formatter: 'INT',
            },
            {
              key: 'coverage',
              name: 'coverage',
              metric: 'coverage',
              value: '50',
              formatter: 'PERCENT',
            },
          ],
        },
      ]);

      const result = await controller.evaluate();

      expect(result.signals).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: 'complexity_hotspot' })])
      );
    });

    it('handles pairing service failure gracefully', async () => {
      const { controller, mockPairingService } = makeEmptyController();
      mockPairingService.getPairingIndex.mockRejectedValue(new Error('No commits'));

      const result = await controller.evaluate();

      expect(result).toBeDefined();
      expect(result.summary.avgPairingIndex).toBe(0);
    });

    it('returns signals with expected structure', async () => {
      const { controller } = makeEmptyController();
      const result = await controller.evaluate();

      for (const signal of result.signals) {
        expect(signal).toHaveProperty('id');
        expect(signal).toHaveProperty('title');
        expect(signal).toHaveProperty('description');
        expect(signal).toHaveProperty('severity');
        expect(signal).toHaveProperty('category');
        expect(signal).toHaveProperty('metrics');
        expect(Array.isArray(signal.metrics)).toBe(true);
        expect(['critical', 'warning', 'good']).toContain(signal.severity);
      }
    });
  });
});
