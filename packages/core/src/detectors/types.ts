import type { MetricNamespace } from '../domain/metrics/metric-catalog';

export type DetectorNamespace = Exclude<MetricNamespace, 'eh'>;

export interface DetectionEvidence {
  patternId?: string;
  description: string;
  captures?: Record<string, string>;
  details?: Record<string, unknown>;
}

export interface DetectionMatch<TItem> {
  item: TItem;
  evidence: DetectionEvidence;
}

export interface DetectionReport<TItem> {
  detectorId: string;
  namespace: DetectorNamespace;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<DetectionMatch<TItem>>;
  unmatched: TItem[];
  summary?: Record<string, unknown>;
}

export interface Detector<TItem, TInput = TItem[]> {
  readonly id: string;
  readonly namespace: DetectorNamespace;
  readonly description: string;
  detect(input: TInput): DetectionReport<TItem>;
}

export interface DetectionReportInput<TItem> {
  detectorId: string;
  namespace: DetectorNamespace;
  total: number;
  matched: Array<DetectionMatch<TItem>>;
  unmatched: TItem[];
  summary?: Record<string, unknown>;
}

export function buildDetectionReport<TItem>(
  input: DetectionReportInput<TItem>
): DetectionReport<TItem> {
  const matchedCount = input.matched.length;
  const unmatchedCount = input.unmatched.length;
  const matchRate = input.total === 0 ? Number.NaN : matchedCount / input.total;
  const matchPercent = Number.isNaN(matchRate) ? Number.NaN : Math.round(matchRate * 10000) / 100;

  return {
    detectorId: input.detectorId,
    namespace: input.namespace,
    total: input.total,
    matchedCount,
    unmatchedCount,
    matchRate,
    matchPercent,
    matched: input.matched,
    unmatched: input.unmatched,
    ...(input.summary === undefined ? {} : { summary: input.summary }),
  };
}
