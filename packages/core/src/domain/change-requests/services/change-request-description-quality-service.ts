import type { ChangeRequestDetails } from '../change-request-types';
import type {
  ChangeRequestDescriptionAssessment,
  ChangeRequestDescriptionAuthorSummary,
  ChangeRequestDescriptionQuality,
  DescriptionQualityGradeDistribution,
  DescriptionSignalCoverage,
} from '../change-request-description-types';
import { DESCRIPTION_SIGNAL_DEFINITIONS } from '../change-request-description-types';
import type { MetricSample } from '../../metric-samples';
import { computeMetricSamples } from '../../metric-samples';
import { ChangeRequestDescriptionAnalyzer } from './change-request-description-analyzer';

const LOW_QUALITY_SCORE = 60;
const DEFAULT_TOP = 10;

export class ChangeRequestDescriptionQualityService {
  constructor(private readonly analyzer = new ChangeRequestDescriptionAnalyzer()) {}

  assess(
    changeRequests: ChangeRequestDetails[],
    top = DEFAULT_TOP
  ): ChangeRequestDescriptionQuality {
    const assessments = changeRequests.map((changeRequest) => this.analyzer.analyze(changeRequest));
    const described = assessments.filter((assessment) => assessment.grade !== 'missing');
    const maxRows = this.normalizeTop(top);

    return {
      totalChangeRequests: assessments.length,
      withDescription: described.length,
      missingDescription: assessments.length - described.length,
      averageScore: this.average(assessments.map((assessment) => assessment.score)),
      medianScore: this.median(assessments.map((assessment) => assessment.score)),
      averageScoreWithDescription: this.average(described.map((assessment) => assessment.score)),
      gradeDistribution: this.buildGradeDistribution(assessments),
      signalCoverage: this.buildSignalCoverage(assessments),
      byAuthor: this.buildAuthorSummaries(assessments),
      lowestScoring: [...assessments]
        .sort((a, b) => a.score - b.score || a.number - b.number)
        .slice(0, maxRows),
      highestScoring: [...described]
        .sort((a, b) => b.score - a.score || a.number - b.number)
        .slice(0, maxRows),
    };
  }

  private buildGradeDistribution(
    assessments: ChangeRequestDescriptionAssessment[]
  ): DescriptionQualityGradeDistribution {
    const distribution: DescriptionQualityGradeDistribution = {
      excellent: 0,
      good: 0,
      fair: 0,
      poor: 0,
      missing: 0,
    };

    for (const assessment of assessments) {
      distribution[assessment.grade] += 1;
    }

    return distribution;
  }

  private buildSignalCoverage(
    assessments: ChangeRequestDescriptionAssessment[]
  ): DescriptionSignalCoverage[] {
    return DESCRIPTION_SIGNAL_DEFINITIONS.map((definition) => {
      const withSignal = assessments.filter((assessment) =>
        assessment.signals.some((signal) => signal.id === definition.id && signal.present)
      ).length;
      const withoutSignal = assessments.length - withSignal;
      const coverage = assessments.length === 0 ? 0 : (withSignal / assessments.length) * 100;

      return {
        id: definition.id,
        label: definition.label,
        weight: definition.weight,
        withSignal,
        withoutSignal,
        coverage: this.round(coverage),
      };
    });
  }

  private buildAuthorSummaries(
    assessments: ChangeRequestDescriptionAssessment[]
  ): ChangeRequestDescriptionAuthorSummary[] {
    const groups = new Map<string, ChangeRequestDescriptionAssessment[]>();

    for (const assessment of assessments) {
      const existing = groups.get(assessment.author) || [];
      existing.push(assessment);
      groups.set(assessment.author, existing);
    }

    return Array.from(groups.entries())
      .map(([author, items]) => ({
        author,
        changeRequests: items.length,
        averageScore: this.average(items.map((item) => item.score)),
        missingDescriptions: items.filter((item) => item.grade === 'missing').length,
        lowQuality: items.filter(
          (item) => item.grade !== 'missing' && item.score < LOW_QUALITY_SCORE
        ).length,
      }))
      .sort((a, b) => a.averageScore - b.averageScore || a.author.localeCompare(b.author));
  }

  private average(values: number[]): number {
    if (values.length === 0) {
      return 0;
    }

    return this.round(values.reduce((total, value) => total + value, 0) / values.length);
  }

  private median(values: number[]): number {
    if (values.length === 0) {
      return 0;
    }

    const samples: Array<MetricSample<unknown>> = values.map((value) => ({
      value,
      timestamp: '',
      item: undefined,
    }));

    return this.round(computeMetricSamples(samples, 'median'));
  }

  private normalizeTop(top: number | undefined): number {
    if (top === undefined || !Number.isFinite(top)) {
      return DEFAULT_TOP;
    }

    return Math.max(0, Math.floor(top));
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
