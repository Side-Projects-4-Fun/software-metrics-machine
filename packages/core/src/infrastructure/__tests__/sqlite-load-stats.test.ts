import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockLoggerBuilder } from '../../test/infrastructure/mock-logger-builder';
import {
  buildSqliteLoadStats,
  computePayloadBytes,
  isSqliteDebugEnabled,
  logSqliteLoadStats,
  SQLITE_LOAD_WARNING_THRESHOLD_BYTES,
} from '../sqlite-load-stats';
import { SqliteLoadStatsBuilder } from '../../test/infrastructure/sqlite-load-stats-builder';

const MEGABYTE = 1024 * 1024;

describe('sqlite load stats', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('sums payload characters across rows', () => {
    const bytes = computePayloadBytes([{ payload: 'abc' }, { payload: 'de' }, { payload: '' }]);

    expect(bytes).toBe(5);
  });

  it('returns an empty byte count for no rows', () => {
    expect(computePayloadBytes([])).toBe(0);
  });

  it('builds load stats from rows, namespace, and timings', () => {
    const stats = buildSqliteLoadStats({
      namespace: 'github/prs.json',
      rows: [{ payload: 'abc' }, { payload: 'defgh' }],
      startedAtMs: Date.now(),
      heapUsedBeforeBytes: 1024,
    });

    expect(stats).toMatchObject({
      namespace: 'github/prs.json',
      rows: 2,
      payloadBytes: 8,
      heapUsedBeforeBytes: 1024,
    });
    expect(stats.durationMs).toBeGreaterThanOrEqual(0);
    expect(stats.heapUsedAfterBytes).toBeGreaterThan(0);
    expect(stats.heapUsedDeltaBytes).toBe(stats.heapUsedAfterBytes - 1024);
    expect(stats.heapTotalBytes).toBeGreaterThan(0);
    expect(stats.rssBytes).toBeGreaterThan(0);
  });

  it('uses a 256 MB warning threshold', () => {
    expect(SQLITE_LOAD_WARNING_THRESHOLD_BYTES).toBe(256 * MEGABYTE);
  });

  it('enables diagnostics only for truthy SMM_SQLITE_DEBUG values', () => {
    expect(isSqliteDebugEnabled({})).toBe(false);
    expect(isSqliteDebugEnabled({ SMM_SQLITE_DEBUG: '' })).toBe(false);
    expect(isSqliteDebugEnabled({ SMM_SQLITE_DEBUG: 'false' })).toBe(false);
    expect(isSqliteDebugEnabled({ SMM_SQLITE_DEBUG: '0' })).toBe(false);
    expect(isSqliteDebugEnabled({ SMM_SQLITE_DEBUG: 'true' })).toBe(true);
    expect(isSqliteDebugEnabled({ SMM_SQLITE_DEBUG: 'TRUE' })).toBe(true);
    expect(isSqliteDebugEnabled({ SMM_SQLITE_DEBUG: ' 1 ' })).toBe(true);
  });

  it('logs nothing when SMM_SQLITE_DEBUG is not enabled', () => {
    vi.stubEnv('SMM_SQLITE_DEBUG', '');
    const logger = new MockLoggerBuilder().withLevel('WARN').build();
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    logSqliteLoadStats(logger, new SqliteLoadStatsBuilder().withPayloadSize(10).build(), 5);

    expect(logger.warn).not.toHaveBeenCalled();
    expect(stderrSpy).not.toHaveBeenCalled();
  });

  it('emits a warning with memory consumption when enabled and over the threshold', () => {
    vi.stubEnv('SMM_SQLITE_DEBUG', 'true');
    const logger = new MockLoggerBuilder().withLevel('WARN').build();

    logSqliteLoadStats(logger, new SqliteLoadStatsBuilder().withPayloadSize(10).build(), 5);

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('github/prs.json'),
      expect.objectContaining({
        namespace: 'github/prs.json',
        rows: 1,
        payloadBytes: 10,
        warningThresholdBytes: 5,
        durationMs: expect.any(Number),
        heapUsedBeforeBytes: 1024,
        heapUsedAfterBytes: expect.any(Number),
        heapUsedDeltaBytes: expect.any(Number),
        heapTotalBytes: expect.any(Number),
        rssBytes: expect.any(Number),
      })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('heap used'),
      expect.anything()
    );
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('RSS'), expect.anything());
  });

  it('emits a status entry with memory consumption for loads under the threshold', () => {
    vi.stubEnv('SMM_SQLITE_DEBUG', 'true');
    const logger = new MockLoggerBuilder().withLevel('INFO').build();

    logSqliteLoadStats(logger, new SqliteLoadStatsBuilder().withPayloadSize(3).build(), 5);

    expect(logger.info).toHaveBeenCalledWith(
      expect.stringContaining('github/prs.json'),
      expect.objectContaining({
        namespace: 'github/prs.json',
        rows: 1,
        payloadBytes: 3,
        warningThresholdBytes: 5,
        heapUsedBeforeBytes: 1024,
        heapUsedAfterBytes: expect.any(Number),
        heapUsedDeltaBytes: expect.any(Number),
        heapTotalBytes: expect.any(Number),
        rssBytes: expect.any(Number),
      })
    );
    expect(logger.info).toHaveBeenCalledWith(
      expect.stringContaining('heap used'),
      expect.anything()
    );
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('RSS'), expect.anything());
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('writes the warning to stderr when the logger level suppresses warnings', () => {
    vi.stubEnv('SMM_SQLITE_DEBUG', 'true');
    const logger = new MockLoggerBuilder().withLevel('CRITICAL').build();
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    logSqliteLoadStats(logger, new SqliteLoadStatsBuilder().withPayloadSize(10).build(), 5);

    expect(logger.warn).not.toHaveBeenCalled();
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('github/prs.json'));
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('threshold'));
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('heap used'));
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('RSS'));
  });

  it('writes the status to stderr when the logger level suppresses info and warnings', () => {
    vi.stubEnv('SMM_SQLITE_DEBUG', 'true');
    const logger = new MockLoggerBuilder().withLevel('CRITICAL').build();
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    logSqliteLoadStats(logger, new SqliteLoadStatsBuilder().withPayloadSize(3).build(), 5);

    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('github/prs.json'));
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('heap used'));
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining('RSS'));
  });
});
