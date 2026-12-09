export type OutlierMode = 'include' | 'flag' | 'exclude';
export type WeekendsMode = 'include' | 'exclude' | 'weekends_only';

export interface MetricCleaningOptions {
  weekends?: WeekendsMode;
  outlierMode?: OutlierMode;
}

export interface MetricSample<Item = unknown> {
  value: number;
  timestamp: string;
  item: Item;
}

export interface MetricOutlier<Item = unknown> {
  value: number;
  timestamp: string;
  item: Item;
  lowerBound: number;
  upperBound: number;
}

export interface CleanedMetricSamples<Item = unknown> {
  samples: Array<MetricSample<Item>>;
  outliers: Array<MetricOutlier<Item>>;
  originalCount: number;
  filteredCount: number;
}

export function cleanMetricSamples<Item>(
  samples: Array<MetricSample<Item>>,
  options?: MetricCleaningOptions
): CleanedMetricSamples<Item> {
  const weekends = options?.weekends || 'include';
  const outlierMode = options?.outlierMode || 'include';
  const weekendFilteredSamples = samples.filter((sample) =>
    shouldIncludeTimestampForWeekendsMode(sample.timestamp, weekends)
  );
  const outliers = outlierMode === 'include' ? [] : findIqrOutliers(weekendFilteredSamples);
  const includedSamples =
    outlierMode === 'exclude'
      ? weekendFilteredSamples.filter(
          (sample) => !outliers.some((outlier) => outlier.item === sample.item)
        )
      : weekendFilteredSamples;

  return {
    samples: includedSamples,
    outliers,
    originalCount: samples.length,
    filteredCount: samples.length - includedSamples.length,
  };
}

export type MetricMethod = 'average' | 'median' | 'p75' | 'p90' | 'p95' | 'min' | 'max';

export function computeMetricSamples<Item>(
  samples: Array<MetricSample<Item>>,
  method: MetricMethod = 'average'
): number {
  if (samples.length === 0) return 0;
  const values = samples.map((s) => s.value).sort((a, b) => a - b);

  switch (method) {
    case 'average':
      return values.reduce((a, b) => a + b, 0) / values.length;
    case 'median':
      return percentile(values, 0.5);
    case 'p75':
      return percentile(values, 0.75);
    case 'p90':
      return percentile(values, 0.9);
    case 'p95':
      return percentile(values, 0.95);
    case 'min':
      return values[0];
    case 'max':
      return values[values.length - 1];
  }
}

export function averageMetricSamples<Item>(samples: Array<MetricSample<Item>>): number {
  return computeMetricSamples(samples, 'average');
}

export function parseMetricCleaningOptions(options: {
  weekends?: string;
  outlierMode?: string;
  outliers?: string;
}): MetricCleaningOptions {
  const outlierMode = normalizeOutlierMode(options.outlierMode || options.outliers);
  return {
    weekends: normalizeWeekendsMode(options.weekends),
    outlierMode,
  };
}

function normalizeOutlierMode(value?: string): OutlierMode {
  const normalized = (value || 'include').toLowerCase();
  return normalized === 'flag' || normalized === 'exclude' ? normalized : 'include';
}

function normalizeWeekendsMode(value?: string): WeekendsMode {
  const normalized = (value || 'include').toLowerCase();
  return normalized === 'exclude' || normalized === 'weekends_only' ? normalized : 'include';
}

export function shouldIncludeTimestampForWeekendsMode(
  timestamp: string | undefined,
  weekends: WeekendsMode = 'include',
  isWeekdayFn: (timestamp?: string) => boolean = isWeekday
): boolean {
  if (weekends === 'include') {
    return true;
  }

  const weekday = isWeekdayFn(timestamp);
  return weekends === 'exclude' ? weekday : !weekday;
}

function isWeekday(timestamp?: string): boolean {
  if (!timestamp) {
    return true;
  }

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return true;
  }
  const day = date.getDay();
  return day >= 1 && day <= 5;
}

function findIqrOutliers<Item>(samples: Array<MetricSample<Item>>): Array<MetricOutlier<Item>> {
  if (samples.length < 4) {
    return [];
  }

  const values = samples.map((sample) => sample.value).sort((a, b) => a - b);
  const q1 = percentile(values, 0.25);
  const q3 = percentile(values, 0.75);
  const iqr = q3 - q1;

  if (iqr === 0) {
    return [];
  }

  const lowerBound = q1 - 1.5 * iqr;
  const upperBound = q3 + 1.5 * iqr;

  return samples
    .filter((sample) => sample.value < lowerBound || sample.value > upperBound)
    .map((sample) => ({
      value: sample.value,
      timestamp: sample.timestamp,
      item: sample.item,
      lowerBound,
      upperBound,
    }));
}

function percentile(values: number[], ratio: number): number {
  const index = (values.length - 1) * ratio;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);

  if (lower === upper) {
    return values[lower];
  }

  return values[lower] + (values[upper] - values[lower]) * (index - lower);
}
