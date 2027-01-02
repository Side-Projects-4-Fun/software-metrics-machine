import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it, vi } from 'vitest';
import type { EnvironmentConfiguration } from '../../..';
import {
  RepositoryFactory,
  SqliteRepository,
  SonarqubeFetchMetricsRepository,
  type CodeMetric,
  type SonarqubeComponentMeasure,
  type SonarqubeComponentTreeMeasure,
} from '../../..';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';
import { TestConfigurationBuilder } from '../../../test/domain/configuration-builder';
import { SonarqubeMeasuresClientBuilder } from '../../../test/sonarqube/sonarqube-client-builder';
import {
  CodeMetricBuilder,
  SonarqubeComponentMeasureBuilder,
  SonarqubeComponentTreeMeasureBuilder,
} from '../../../test/sonarqube/sonarqube-builders';

async function seedHistoricalCache(cacheDir: string, entries: CodeMetric[][]): Promise<void> {
  const store = {
    entries: entries.map((data) => ({ fetchedAt: new Date().toISOString(), data })),
  };
  const configuration = createConfiguration(cacheDir);
  const repo = createSqliteRepo<typeof store>(cacheDir, 'historical-measures.json', configuration);
  await repo.save(store);
}

async function readHistoricalCache(cacheDir: string): Promise<{
  entries: Array<{ fetchedAt: string; data: CodeMetric[] }>;
}> {
  const configuration = createConfiguration(cacheDir);
  const repo = createSqliteRepo<{
    entries: Array<{ fetchedAt: string; data: CodeMetric[] }>;
  }>(cacheDir, 'historical-measures.json', configuration);
  return (await repo.load()) || { entries: [] };
}

function createConfiguration(cacheDir: string): EnvironmentConfiguration {
  return new TestConfigurationBuilder()
    .withBaseDirectory(cacheDir)
    .withSonarqubePath(cacheDir)
    .build();
}

function createSqliteRepo<Item>(
  cacheDir: string,
  fileName: string,
  configuration: EnvironmentConfiguration
): SqliteRepository<Item> {
  const filePath = path.join(cacheDir, fileName);
  return new SqliteRepository<Item>(
    RepositoryFactory.getSqliteDatabasePath(configuration),
    RepositoryFactory.getSqliteNamespace(filePath, configuration),
    new MockLoggerBuilder().build()
  );
}

describe('SonarqubeFetchMetricsRepository', () => {
  const logger = new MockLoggerBuilder().build();

  describe('fetchQualityMetrics', () => {
    it('fetches metrics from the client and appends a timestamped entry to the cache', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-measures-'));
      const measures = new SonarqubeComponentMeasureBuilder().build();
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchComponentMeasures = vi
        .spyOn(sonarqubeClient, 'fetchComponentMeasures')
        .mockResolvedValue(measures);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const result = await repository.fetchQualityMetrics({ metrics: ['coverage'] });

      expect(fetchComponentMeasures).toHaveBeenCalledWith({ metrics: ['coverage'] });
      expect(result).toEqual(measures);

      const stored = await createSqliteRepo<{
        entries: Array<{ fetchedAt: string; data: SonarqubeComponentMeasure }>;
      }>(cacheDir, 'measures.json', configuration).load();
      if (!stored) {
        throw new Error('Expected measures cache entry to be stored');
      }
      expect(stored.entries).toHaveLength(1);
      expect(stored.entries[0].data).toEqual(measures);
      expect(typeof stored.entries[0].fetchedAt).toBe('string');
    });
  });

  describe('fetchComponentTree', () => {
    it('fetches the component tree from the client and appends a timestamped entry to the cache', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-tree-'));
      const tree = [new SonarqubeComponentTreeMeasureBuilder().build()];
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchComponentTree = vi
        .spyOn(sonarqubeClient, 'fetchComponentTree')
        .mockResolvedValue(tree);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const result = await repository.fetchComponentTree({
        component: 'my-project',
        depth: 1,
        metrics: ['ncloc'],
      });

      expect(fetchComponentTree).toHaveBeenCalledWith({
        component: 'my-project',
        depth: 1,
        metrics: ['ncloc'],
      });
      expect(result).toEqual(tree);

      const stored = await createSqliteRepo<{
        entries: Array<{ fetchedAt: string; data: SonarqubeComponentTreeMeasure[] }>;
      }>(cacheDir, 'component-tree.json', configuration).load();
      if (!stored) {
        throw new Error('Expected component tree cache entry to be stored');
      }
      expect(stored.entries).toHaveLength(1);
      expect(stored.entries[0].data).toEqual(tree);
    });

    it('wraps client errors with a descriptive message', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-tree-err-'));
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      vi.spyOn(sonarqubeClient, 'fetchComponentTree').mockRejectedValue(new Error('network down'));
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      await expect(repository.fetchComponentTree()).rejects.toThrow(
        'Failed to fetch component tree: network down'
      );
    });

    it('logs that defaults will be applied when called without options', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-tree-log-'));
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      vi.spyOn(sonarqubeClient, 'fetchComponentTree').mockResolvedValue([
        new SonarqubeComponentTreeMeasureBuilder().build(),
      ]);
      const configuration = createConfiguration(cacheDir);
      const logger = new MockLoggerBuilder().build();

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      await repository.fetchComponentTree();

      expect(logger.debug).toHaveBeenCalledWith(
        'Fetching component tree: no options provided — defaults will be applied'
      );
    });

    it('logs the provided options as JSON when options are given', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-tree-log-opt-'));
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      vi.spyOn(sonarqubeClient, 'fetchComponentTree').mockResolvedValue([
        new SonarqubeComponentTreeMeasureBuilder().build(),
      ]);
      const configuration = createConfiguration(cacheDir);
      const logger = new MockLoggerBuilder().build();

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      await repository.fetchComponentTree({ component: 'my-project', depth: 1 });

      expect(logger.debug).toHaveBeenCalledWith(
        'Fetching component tree: {"component":"my-project","depth":1}'
      );
    });
  });

  describe('fetchHistoricalMeasures', () => {
    it('plain fetch: calls the client as-is and caches the result when no cache, range or incremental flags are given', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-plain-'));
      const fresh = [new CodeMetricBuilder().build()];
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchHistoricalMeasures = vi
        .spyOn(sonarqubeClient, 'fetchHistoricalMeasures')
        .mockResolvedValue(fresh);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const result = await repository.fetchHistoricalMeasures({ metrics: ['coverage'] });

      expect(fetchHistoricalMeasures).toHaveBeenCalledWith({ metrics: ['coverage'] });
      expect(result).toEqual(fresh);

      const stored = await readHistoricalCache(cacheDir);
      expect(stored.entries).toHaveLength(1);
      expect(stored.entries[0].data).toEqual(fresh);
    });

    it('incremental update with a non-empty cache: fetches from the latest cached date and merges, de-duping by metric+timestamp', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-incr-'));
      const cachedMetric = new CodeMetricBuilder()
        .withKey('coverage_2026-05-01')
        .withTimestamp('2026-05-01T00:00:00.000Z')
        .build();
      await seedHistoricalCache(cacheDir, [[cachedMetric]]);

      const freshDuplicate = new CodeMetricBuilder()
        .withKey('coverage_2026-05-01')
        .withTimestamp('2026-05-01T00:00:00.000Z')
        .withValue('99.9') // should be ignored: cached entry wins because key already present
        .build();
      const freshNew = new CodeMetricBuilder()
        .withKey('coverage_2026-05-10')
        .withTimestamp('2026-05-10T00:00:00.000Z')
        .build();
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchHistoricalMeasures = vi
        .spyOn(sonarqubeClient, 'fetchHistoricalMeasures')
        .mockResolvedValue([freshDuplicate, freshNew]);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const result = await repository.fetchHistoricalMeasures({
        metrics: ['coverage'],
        incrementalUpdate: true,
      });

      expect(fetchHistoricalMeasures).toHaveBeenCalledWith({
        metrics: ['coverage'],
        startDate: '2026-05-01T00:00:00.000Z',
        endDate: undefined,
      });

      expect(result).toHaveLength(2);
      expect(result).toEqual(expect.arrayContaining([cachedMetric, freshNew]));
      // the cached entry's value is preserved, not overwritten by the duplicate fresh one
      expect(result.find((m) => m.timestamp === '2026-05-01T00:00:00.000Z')?.value).toBe('80.0');

      const stored = await readHistoricalCache(cacheDir);
      expect(stored.entries).toHaveLength(2);
      expect(stored.entries[1].data).toEqual(result);
    });

    it('incremental update with an empty cache falls through to plain fetch', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-incr-empty-'));
      const fresh = [new CodeMetricBuilder().build()];
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchHistoricalMeasures = vi
        .spyOn(sonarqubeClient, 'fetchHistoricalMeasures')
        .mockResolvedValue(fresh);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const options = { metrics: ['coverage'], incrementalUpdate: true };
      const result = await repository.fetchHistoricalMeasures(options);

      // Falls through past the incremental branch (empty cache) into the plain fetch,
      // which forwards the full options object unchanged.
      expect(fetchHistoricalMeasures).toHaveBeenCalledWith(options);
      expect(result).toEqual(fresh);
    });

    it('manual date range with a non-empty cache: fetches for that range and merges with the cache', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-range-'));
      const cachedMetric = new CodeMetricBuilder()
        .withKey('coverage_2026-04-01')
        .withTimestamp('2026-04-01T00:00:00.000Z')
        .build();
      await seedHistoricalCache(cacheDir, [[cachedMetric]]);

      const freshMetric = new CodeMetricBuilder()
        .withKey('coverage_2026-04-15')
        .withTimestamp('2026-04-15T00:00:00.000Z')
        .build();
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchHistoricalMeasures = vi
        .spyOn(sonarqubeClient, 'fetchHistoricalMeasures')
        .mockResolvedValue([freshMetric]);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const result = await repository.fetchHistoricalMeasures({
        metrics: ['coverage'],
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2026-04-30T00:00:00.000Z',
      });

      expect(fetchHistoricalMeasures).toHaveBeenCalledWith({
        metrics: ['coverage'],
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2026-04-30T00:00:00.000Z',
      });
      expect(result).toEqual(expect.arrayContaining([cachedMetric, freshMetric]));
      expect(result).toHaveLength(2);

      const stored = await readHistoricalCache(cacheDir);
      expect(stored.entries).toHaveLength(2);
      expect(stored.entries[1].data).toEqual(result);
    });

    it('manual date range with an empty cache falls through to plain fetch', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-range-empty-'));
      const fresh = [new CodeMetricBuilder().build()];
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchHistoricalMeasures = vi
        .spyOn(sonarqubeClient, 'fetchHistoricalMeasures')
        .mockResolvedValue(fresh);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const options = {
        metrics: ['coverage'],
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2026-04-30T00:00:00.000Z',
      };
      const result = await repository.fetchHistoricalMeasures(options);

      // Falls through past the merge branch (no cache) into the plain fetch,
      // which forwards the full options object unchanged.
      expect(fetchHistoricalMeasures).toHaveBeenCalledWith(options);
      expect(result).toEqual(fresh);
    });

    it('forceRefresh bypasses the date-range merge branch even with a non-empty cache and dates set', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-force-'));
      const cachedMetric = new CodeMetricBuilder()
        .withKey('coverage_2026-04-01')
        .withTimestamp('2026-04-01T00:00:00.000Z')
        .build();
      await seedHistoricalCache(cacheDir, [[cachedMetric]]);

      const fresh = [
        new CodeMetricBuilder()
          .withKey('coverage_2026-06-01')
          .withTimestamp('2026-06-01T00:00:00.000Z')
          .build(),
      ];
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      const fetchHistoricalMeasures = vi
        .spyOn(sonarqubeClient, 'fetchHistoricalMeasures')
        .mockResolvedValue(fresh);
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      const options = {
        metrics: ['coverage'],
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2026-04-30T00:00:00.000Z',
        forceRefresh: true,
      };
      const result = await repository.fetchHistoricalMeasures(options);

      // forceRefresh forwards the full options object through to a plain fetch,
      // with no merge against the cache.
      expect(fetchHistoricalMeasures).toHaveBeenCalledWith(options);
      expect(result).toEqual(fresh);

      const stored = await readHistoricalCache(cacheDir);
      expect(stored.entries).toHaveLength(2);
      expect(stored.entries[1].data).toEqual(fresh);
    });

    it('wraps client errors with a descriptive message', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-err-'));
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      vi.spyOn(sonarqubeClient, 'fetchHistoricalMeasures').mockRejectedValue(new Error('timeout'));
      const configuration = createConfiguration(cacheDir);

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      await expect(repository.fetchHistoricalMeasures()).rejects.toThrow(
        'Failed to fetch historical measures: timeout'
      );
    });

    it('logs that defaults will be applied when called without options', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-log-'));
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      vi.spyOn(sonarqubeClient, 'fetchHistoricalMeasures').mockResolvedValue([
        new CodeMetricBuilder().build(),
      ]);
      const configuration = createConfiguration(cacheDir);
      const logger = new MockLoggerBuilder().build();

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      await repository.fetchHistoricalMeasures();

      expect(logger.debug).toHaveBeenCalledWith(
        'Fetching historical measures: no options provided — defaults will be applied'
      );
    });

    it('logs the provided options as JSON when options are given', async () => {
      const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'smm-sq-hist-log-opt-'));
      const sonarqubeClient = new SonarqubeMeasuresClientBuilder().build();
      vi.spyOn(sonarqubeClient, 'fetchHistoricalMeasures').mockResolvedValue([
        new CodeMetricBuilder().build(),
      ]);
      const configuration = createConfiguration(cacheDir);
      const logger = new MockLoggerBuilder().build();

      const repository = new SonarqubeFetchMetricsRepository(
        sonarqubeClient,
        configuration,
        logger
      );

      await repository.fetchHistoricalMeasures({ metrics: ['coverage'] });

      expect(logger.debug).toHaveBeenCalledWith(
        'Fetching historical measures: {"metrics":["coverage"]}'
      );
    });
  });
});
