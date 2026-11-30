import type { PipelineDashboardRunsByItem } from '../pipeline-types';

export type RunsByPeriod = 'day' | 'week' | 'month';

export function toPeriodKey(inputPeriod: string, period: RunsByPeriod): string {
  if (period === 'day') {
    return inputPeriod;
  }

  const date = new Date(inputPeriod);
  if (Number.isNaN(date.getTime())) {
    return inputPeriod;
  }

  if (period === 'month') {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  const utcDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayOfWeek = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayOfWeek);
  const isoYear = utcDate.getUTCFullYear();
  const firstDay = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((utcDate.getTime() - firstDay.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

export function aggregateRunsByPeriod(
  metrics: PipelineDashboardRunsByItem[],
  period: RunsByPeriod
): PipelineDashboardRunsByItem[] {
  if (period === 'day') {
    return metrics;
  }

  const runsByPeriodAndWorkflow = new Map<string, number>();

  for (const item of metrics) {
    const normalizedPeriod = toPeriodKey(item.period, period);
    const key = `${normalizedPeriod}||${item.workflow}`;
    runsByPeriodAndWorkflow.set(key, (runsByPeriodAndWorkflow.get(key) || 0) + item.runs);
  }

  return Array.from(runsByPeriodAndWorkflow.entries())
    .map(([key, runs]) => {
      const [normalizedPeriod, workflow] = key.split('||');
      return { period: normalizedPeriod, workflow, runs };
    })
    .sort((left, right) => {
      const periodComparison = left.period.localeCompare(right.period);
      if (periodComparison !== 0) {
        return periodComparison;
      }
      return left.workflow.localeCompare(right.workflow);
    });
}
