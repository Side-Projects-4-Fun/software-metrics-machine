import type { ChangeRequestFilters } from '../../domain/change-requests';
import { BaseMetric } from '../metric';
import type { EngineeringHealthDependencies } from '../dependencies';
import type {
  EngineeringHealthMetricTarget,
  EngineeringHealthMetricValue,
  MetricCalculationInput,
} from '../types';

function toChangeRequestFilters(input?: MetricCalculationInput): ChangeRequestFilters {
  return {
    startDate: input?.startDate,
    endDate: input?.endDate,
    labels: input?.changeRequestLabels,
    rawFilters: input?.rawFilters,
  };
}

function toPatternString(value?: string | string[]): string | undefined {
  if (!value) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value.join('\n');
  }

  return value;
}

function safePercentage(numerator: number, denominator: number): number {
  if (denominator === 0) {
    return 0;
  }

  return (numerator / denominator) * 100;
}

export class ReviewTimeMetric extends BaseMetric {
  readonly id = 'review-time' as const;
  readonly category = 'collaboration' as const;

  constructor(private readonly dependencies: EngineeringHealthDependencies) {
    super();
  }

  async calculate(input?: MetricCalculationInput): Promise<EngineeringHealthMetricValue> {
    const rows = await this.dependencies.changeRequestsService.getReviewTime(
      toChangeRequestFilters(input),
      input?.top,
      'average'
    );
    const sum = rows.reduce((acc: number, row) => acc + row.value, 0);
    const average = rows.length > 0 ? sum / rows.length : 0;

    return {
      value: Number(average.toFixed(2)),
      unit: 'days',
      direction: 'lower_is_better',
      sampleSize: rows.length,
    };
  }

  target(): EngineeringHealthMetricTarget {
    return {
      operator: 'lt',
      value: 1,
      description: 'SMM convention: average review time below one day.',
    };
  }
}

export class ReviewParticipationMetric extends BaseMetric {
  readonly id = 'review-participation' as const;
  readonly category = 'collaboration' as const;

  constructor(private readonly dependencies: EngineeringHealthDependencies) {
    super();
  }

  async calculate(input?: MetricCalculationInput): Promise<EngineeringHealthMetricValue> {
    const commentsByAuthor = await this.dependencies.changeRequestsService.getCommentsByAuthor(
      toChangeRequestFilters(input),
      input?.top
    );
    const totalComments = commentsByAuthor.reduce((sum, item) => sum + item.count, 0);
    const uniqueParticipants = commentsByAuthor.length;

    return {
      value: uniqueParticipants,
      unit: 'reviewers',
      direction: 'higher_is_better',
      sampleSize: totalComments,
      details: {
        totalComments,
      },
    };
  }

  target(): EngineeringHealthMetricTarget {
    return {
      operator: 'gte',
      value: 3,
      description: 'SMM convention: at least three active reviewers in the selected window.',
    };
  }
}

export class PairProgrammingMetric extends BaseMetric {
  readonly id = 'pair-programming' as const;
  readonly category = 'collaboration' as const;

  constructor(private readonly dependencies: EngineeringHealthDependencies) {
    super();
  }

  async calculate(input?: MetricCalculationInput): Promise<EngineeringHealthMetricValue> {
    const result = await this.dependencies.pairingService.getPairingIndex({
      startDate: input?.startDate,
      endDate: input?.endDate,
    });

    return {
      value: result.pairingIndexPercentage,
      unit: '%',
      direction: 'higher_is_better',
      sampleSize: result.totalAnalyzedCommits,
      details: {
        pairedCommits: result.pairedCommits,
      },
    };
  }

  target(): EngineeringHealthMetricTarget {
    return {
      operator: 'gte',
      value: 30,
      description: 'SMM convention: pairing index at or above thirty percent.',
    };
  }
}

export class KnowledgeDistributionMetric extends BaseMetric {
  readonly id = 'knowledge-distribution' as const;
  readonly category = 'collaboration' as const;

  constructor(private readonly dependencies: EngineeringHealthDependencies) {
    super();
  }

  async calculate(input?: MetricCalculationInput): Promise<EngineeringHealthMetricValue> {
    const ownership = await this.dependencies.codemaatService.getEntityOwnership({
      ignoreFiles: toPatternString(input?.ignorePatterns),
      includeOnly: toPatternString(input?.includePatterns),
    });

    const byAuthor = new Map<string, number>();
    let totalTouchedLines = 0;

    for (const row of ownership) {
      const touched = (row.added || 0) + (row.deleted || 0);
      totalTouchedLines += touched;
      byAuthor.set(row.author, (byAuthor.get(row.author) || 0) + touched);
    }

    const topOwnerShare =
      byAuthor.size === 0 || totalTouchedLines === 0
        ? 0
        : Math.max(
            ...Array.from(byAuthor.values()).map((value) =>
              safePercentage(value, totalTouchedLines)
            )
          );

    return {
      value: Number((100 - topOwnerShare).toFixed(2)),
      unit: '%',
      direction: 'higher_is_better',
      sampleSize: ownership.length,
      details: {
        topOwnerShare: Number(topOwnerShare.toFixed(2)),
        contributors: byAuthor.size,
      },
    };
  }

  target(): EngineeringHealthMetricTarget {
    return {
      operator: 'gte',
      value: 60,
      description: 'SMM convention: knowledge distribution score at or above sixty percent.',
    };
  }
}
