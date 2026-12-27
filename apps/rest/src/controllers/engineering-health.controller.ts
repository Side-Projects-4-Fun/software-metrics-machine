import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type {
  EngineeringHealthEvaluation,
  EngineeringHealthEvaluationInput,
  EngineeringHealthMetricCategory,
  EngineeringHealthMetricId,
  EngineeringHealthOrchestrator,
} from '@smmachine/core';
import { formatMetricValue } from '@smmachine/utils';
import { requireSingleStringQueryParam } from '../utils/query-param';

interface EngineeringHealthQuery {
  metric?: string;
  category?: string;
  start_date?: string;
  end_date?: string;
  compare_start_date?: string;
  compare_end_date?: string;
  change_request_labels?: string;
  raw_filters?: unknown;
  period?: 'day' | 'week' | 'month';
  weekends?: 'include' | 'exclude' | 'weekends_only';
  outlier_mode?: 'include' | 'flag' | 'exclude';
}

function parseCsv(value?: string): string[] | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return parsed.length > 0 ? parsed : undefined;
}

@ApiTags('Engineering Health')
@Controller()
export class EngineeringHealthController {
  constructor(
    @Inject('EngineeringHealthOrchestrator')
    private readonly orchestrator: EngineeringHealthOrchestrator
  ) {}

  @Get('/engineering-health/evaluate')
  async evaluate(@Query() query: EngineeringHealthQuery): Promise<EngineeringHealthEvaluation> {
    const metrics = parseCsv(query.metric) as EngineeringHealthMetricId[] | undefined;
    const category = query.category as EngineeringHealthMetricCategory | undefined;
    const rawFilters = requireSingleStringQueryParam(query.raw_filters, 'raw_filters');

    const input: EngineeringHealthEvaluationInput = {
      metrics,
      category,
      current: {
        startDate: query.start_date,
        endDate: query.end_date,
        changeRequestLabels: query.change_request_labels,
        rawFilters,
        period: query.period,
        weekends: query.weekends,
        outlierMode: query.outlier_mode,
      },
      previous:
        query.compare_start_date || query.compare_end_date
          ? {
              startDate: query.compare_start_date,
              endDate: query.compare_end_date,
              changeRequestLabels: query.change_request_labels,
              rawFilters,
              period: query.period,
              weekends: query.weekends,
              outlierMode: query.outlier_mode,
            }
          : undefined,
    };

    const result = await this.orchestrator.evaluate(input);

    return {
      ...result,
      evaluations: result.evaluations.map((evaluation) => {
        const unit = evaluation.value.unit;
        return {
          ...evaluation,
          value: {
            ...evaluation.value,
            value_formatted: formatMetricValue(evaluation.value.value, unit),
            series: evaluation.value.series?.map((point) => ({
              ...point,
              value_formatted: formatMetricValue(point.value, unit),
            })),
          },
          comparison: {
            ...evaluation.comparison,
            delta_formatted: formatMetricValue(evaluation.comparison.delta, unit),
            current_formatted: formatMetricValue(evaluation.comparison.current, unit),
            previous_formatted: formatMetricValue(evaluation.comparison.previous, unit),
          },
        };
      }),
    };
  }
}
