import type { Logger } from '@smmachine/utils';

export type SqliteLoadStats = {
  namespace: string;
  rows: number;
  payloadBytes: number;
  durationMs: number;
  heapUsedBeforeBytes: number;
  heapUsedAfterBytes: number;
  heapUsedDeltaBytes: number;
  heapTotalBytes: number;
  rssBytes: number;
};

export const SQLITE_LOAD_WARNING_THRESHOLD_BYTES = 256 * 1024 * 1024;

export function computePayloadBytes(rows: ReadonlyArray<{ payload: string }>): number {
  return rows.reduce((total, row) => total + row.payload.length, 0);
}

export function isSqliteDebugEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  const value = env.SMM_SQLITE_DEBUG?.trim().toLowerCase();
  return value === 'true' || value === '1';
}

export function buildSqliteLoadStats(params: {
  namespace: string;
  rows: ReadonlyArray<{ payload: string }>;
  startedAtMs: number;
  heapUsedBeforeBytes: number;
}): SqliteLoadStats {
  const memory = process.memoryUsage();

  return {
    namespace: params.namespace,
    rows: params.rows.length,
    payloadBytes: computePayloadBytes(params.rows),
    durationMs: Date.now() - params.startedAtMs,
    heapUsedBeforeBytes: params.heapUsedBeforeBytes,
    heapUsedAfterBytes: memory.heapUsed,
    heapUsedDeltaBytes: memory.heapUsed - params.heapUsedBeforeBytes,
    heapTotalBytes: memory.heapTotal,
    rssBytes: memory.rss,
  };
}

export function logSqliteLoadStats(
  logger: Logger,
  stats: SqliteLoadStats,
  warningThresholdBytes: number = SQLITE_LOAD_WARNING_THRESHOLD_BYTES
): void {
  if (!isSqliteDebugEnabled()) {
    return;
  }

  const isWarning = stats.payloadBytes >= warningThresholdBytes;
  const message = buildLoadMessage(stats, isWarning ? warningThresholdBytes : undefined);
  const data = {
    namespace: stats.namespace,
    rows: stats.rows,
    payloadBytes: stats.payloadBytes,
    warningThresholdBytes,
    durationMs: stats.durationMs,
    heapUsedBeforeBytes: stats.heapUsedBeforeBytes,
    heapUsedAfterBytes: stats.heapUsedAfterBytes,
    heapUsedDeltaBytes: stats.heapUsedDeltaBytes,
    heapTotalBytes: stats.heapTotalBytes,
    rssBytes: stats.rssBytes,
  };

  if (isWarning) {
    emitAtWarning(logger, message, data);
    return;
  }

  emitAtInfo(logger, message, data);
}

function buildLoadMessage(stats: SqliteLoadStats, warningThresholdBytes?: number): string {
  const threshold =
    warningThresholdBytes === undefined
      ? ''
      : ` (threshold ${formatMegabytes(warningThresholdBytes)} MB)`;

  return (
    `SQLite namespace ${stats.namespace} loaded ${stats.rows} rows with ${formatMegabytes(
      stats.payloadBytes
    )} MB of payload${threshold} in ${stats.durationMs} ms ` +
    `(heap used ${formatMegabytes(stats.heapUsedBeforeBytes)} MB -> ${formatMegabytes(
      stats.heapUsedAfterBytes
    )} MB, delta ${formatMegabytes(stats.heapUsedDeltaBytes)} MB, ` +
    `heap total ${formatMegabytes(stats.heapTotalBytes)} MB, RSS ${formatMegabytes(
      stats.rssBytes
    )} MB)`
  );
}

function emitAtWarning(logger: Logger, message: string, data: Record<string, unknown>): void {
  const level = logger.getLevel();
  if (level === 'DEBUG' || level === 'INFO' || level === 'WARN') {
    logger.warn(message, data);
    return;
  }

  process.stderr.write(`${message}\n`);
}

function emitAtInfo(logger: Logger, message: string, data: Record<string, unknown>): void {
  const level = logger.getLevel();
  if (level === 'DEBUG' || level === 'INFO') {
    logger.info(message, data);
    return;
  }

  process.stderr.write(`${message}\n`);
}

function formatMegabytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}
