import { buildSqliteLoadStats, type SqliteLoadStats } from '../../infrastructure/sqlite-load-stats';

export class SqliteLoadStatsBuilder {
  private payloadSize = 0;

  withPayloadSize(payloadSize: number): this {
    this.payloadSize = payloadSize;
    return this;
  }

  build(): SqliteLoadStats {
    return buildSqliteLoadStats({
      namespace: 'github/prs.json',
      rows: [{ payload: 'x'.repeat(this.payloadSize) }],
      startedAtMs: Date.now(),
      heapUsedBeforeBytes: 1024,
    });
  }
}
