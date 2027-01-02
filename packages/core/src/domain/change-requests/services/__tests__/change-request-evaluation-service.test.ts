import { describe, it, expect } from 'vitest';
import { ChangeRequestEvaluationService } from '../change-request-evaluation-service';
import {
  ChangeRequestDescriptionAssessmentBuilder,
  ChangeRequestDescriptionQualityBuilder,
} from '../../../../test/domain/domain-builders';
import {
  ChangeRequestDashboardDataBuilder,
  ChangeRequestSummaryBuilder,
} from '../../../../test/domain/evaluation-builders';

describe('ChangeRequestEvaluationService', () => {
  const service = new ChangeRequestEvaluationService();

  describe('evaluate', () => {
    it('returns evaluation with generatedAt and signals', () => {
      const data = new ChangeRequestDashboardDataBuilder().build();
      const result = service.evaluate(data);

      expect(result.generatedAt).toBeDefined();
      expect(new Date(result.generatedAt).getTime()).toBeGreaterThan(0);
      expect(Array.isArray(result.signals)).toBe(true);
      expect(result.signals.length).toBeGreaterThan(0);
    });

    it('builds summary with key metrics', () => {
      const data = new ChangeRequestDashboardDataBuilder().build();
      const result = service.evaluate(data);

      expect(result.summary.totalChangeRequests).toBe(50);
      expect(result.summary.mergedChangeRequests).toBe(40);
      expect(result.summary.openChangeRequests).toBe(2);
      expect(result.summary.commentsPerChangeRequest).toBe(3.2);
      expect(result.summary.uniqueAuthors).toBe(8);
      expect(result.summary.topReviewer).toBe('reviewer-a');
      expect(result.summary.bottleneckAuthor).toBe('bob');
    });

    it('flags change request description quality as a collaboration warning', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withDescriptionQuality(
          new ChangeRequestDescriptionQualityBuilder()
            .withTotalChangeRequests(10)
            .withMissingDescription(4)
            .withAverageScore(55)
            .withLowestScoring([
              new ChangeRequestDescriptionAssessmentBuilder()
                .withNumber(7)
                .withScore(10)
                .withGrade('poor')
                .build(),
            ])
            .build()
        )
        .build();

      const result = service.evaluate(data);
      const signal = result.signals.find((item) => item.id === 'description_quality');

      expect(signal?.severity).toBe('warning');
      expect(signal?.category).toBe('collaboration');
      expect(signal?.metrics[0]).toEqual({ label: 'Average score', value: '55.0/100' });
      expect(signal?.metrics[1]).toEqual({ label: 'Missing description', value: '40.0%' });
      expect(result.summary.descriptionQualityScore).toBe(55);
      expect(result.summary.descriptionMissingPercentage).toBe(40);
    });

    it('flags mostly missing descriptions as critical', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withDescriptionQuality(
          new ChangeRequestDescriptionQualityBuilder()
            .withTotalChangeRequests(10)
            .withMissingDescription(6)
            .withAverageScore(30)
            .build()
        )
        .build();

      const result = service.evaluate(data);
      const signal = result.signals.find((item) => item.id === 'description_quality');

      expect(signal?.severity).toBe('critical');
      expect(signal?.title).toBe('Change request descriptions need more context');
    });

    it('reports healthy descriptions as good', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withDescriptionQuality(
          new ChangeRequestDescriptionQualityBuilder()
            .withTotalChangeRequests(10)
            .withMissingDescription(0)
            .withAverageScore(85)
            .build()
        )
        .build();

      const result = service.evaluate(data);
      const signal = result.signals.find((item) => item.id === 'description_quality');

      expect(signal?.severity).toBe('good');
      expect(result.summary.descriptionQualityScore).toBe(85);
      expect(result.summary.descriptionMissingPercentage).toBe(0);
    });
  });

  describe('review time', () => {
    it('flags slowest-reviewed author as critical when > 3 days', () => {
      const data = new ChangeRequestDashboardDataBuilder().build();
      const result = service.evaluate(data);

      const signals = result.signals.filter((s) => s.id === 'review_time');
      expect(signals.length).toBeGreaterThan(0);
      expect(signals[0].severity).toBe('critical');
      expect(signals[0].title).toContain('charlie');
    });

    it('reports good when all authors have fast reviews', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withReviewTime([
          { author: 'alice', value: 0.2 },
          { author: 'bob', value: 0.4 },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'review_time');
      expect(signal!.severity).toBe('good');
      expect(signal!.title).toContain('healthy');
    });

    it('includes second author when multiple slow reviews exist', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withReviewTime([
          { author: 'alice', value: 3.5 },
          { author: 'bob', value: 2.5 },
        ])
        .build();
      const result = service.evaluate(data);

      const second = result.signals.find((s) => s.id === 'review_time_second');
      expect(second).toBeDefined();
      expect(second!.title).toContain('bob');
    });
  });

  describe('reviewer workload', () => {
    it('flags reviewer dominating comments as critical', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withCommentsByAuthor([
          { author: 'reviewer-a', count: 80 },
          { author: 'reviewer-b', count: 5 },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'reviewer_workload');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
      expect(signal!.metrics.find((m) => m.label === 'Share')?.value).toContain('94');
    });

    it('reports good when workload is balanced', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withCommentsByAuthor([
          { author: 'a', count: 10 },
          { author: 'b', count: 9 },
          { author: 'c', count: 8 },
          { author: 'd', count: 7 },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'reviewer_workload');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('open time', () => {
    it('flags rising open time as warning', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withOpenTime([
          { period: '2025-01', value: 2, method: 'average' },
          { period: '2025-02', value: 2.2, method: 'average' },
          { period: '2025-03', value: 5, method: 'average' },
          { period: '2025-04', value: 6, method: 'average' },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'open_time');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('warning');
    });

    it('reports good when open time is low and stable', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withOpenTime([
          { period: '2025-03', value: 1.5, method: 'average' },
          { period: '2025-04', value: 1.3, method: 'average' },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'open_time');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('throughput', () => {
    it('flags growing backlog as critical', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withThroughput([
          { period: '2025-01', opened: 20, closed: 8 },
          { period: '2025-02', opened: 18, closed: 7 },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'throughput');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
    });

    it('reports good when balanced', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withThroughput([
          { period: '2025-01', opened: 10, closed: 10 },
          { period: '2025-02', opened: 12, closed: 11 },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'throughput');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('first comment time', () => {
    it('flags slow first response as critical', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withFirstCommentTime([
          { author: 'alice', value: 2, method: 'average', change_requests_with_comments: 10 },
          { author: 'bob', value: 48, method: 'average', change_requests_with_comments: 5 },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'first_comment');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
    });

    it('reports good when response is fast', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withFirstCommentTime([
          { author: 'alice', value: 2, method: 'average', change_requests_with_comments: 10 },
          { author: 'bob', value: 3, method: 'average', change_requests_with_comments: 8 },
        ])
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'first_comment');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('comment health', () => {
    it('flags zero comments as critical', () => {
      const data = new ChangeRequestDashboardDataBuilder()
        .withSummary(
          new ChangeRequestSummaryBuilder()
            .withCommentsPerChangeRequest(0)
            .withTotalChangeRequests(10)
            .build()
        )
        .build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'comment_health');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
    });

    it('reports good with healthy comment count', () => {
      const data = new ChangeRequestDashboardDataBuilder().build();
      const result = service.evaluate(data);

      const signal = result.signals.find((s) => s.id === 'comment_health');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('empty data', () => {
    it('handles completely empty dashboard', () => {
      const data = new ChangeRequestDashboardDataBuilder().withEmpty().build();
      const result = service.evaluate(data);

      expect(result.signals.length).toBeGreaterThan(0);
      expect(result.summary.totalChangeRequests).toBe(0);
    });
  });
});
