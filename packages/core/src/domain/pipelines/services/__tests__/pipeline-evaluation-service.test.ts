import { describe, it, expect } from 'vitest';
import { PipelineEvaluationService } from '../pipeline-evaluation-service';
import { PipelineDashboardBuilder } from '../../../../test/domain/evaluation-builders';

describe('PipelineEvaluationService', () => {
  const service = new PipelineEvaluationService();

  describe('evaluate', () => {
    it('returns evaluation with generatedAt timestamp', () => {
      const dashboard = new PipelineDashboardBuilder().build();
      const result = service.evaluate(dashboard);

      expect(result.generatedAt).toBeDefined();
      expect(new Date(result.generatedAt).getTime()).toBeGreaterThan(0);
    });

    it('includes all five signal types', () => {
      const dashboard = new PipelineDashboardBuilder().build();
      const result = service.evaluate(dashboard);

      const ids = result.signals.map((s) => s.id);
      expect(ids).toContain('duration_top_job');
      expect(ids).toContain('stability_worst_job');
      expect(ids).toContain('rerun_analysis');
      expect(ids).toContain('slowest_workflow');
      expect(ids).toContain('job_overview');
    });

    it('builds summary with key metrics', () => {
      const dashboard = new PipelineDashboardBuilder().build();
      const result = service.evaluate(dashboard);

      expect(result.summary.totalRuns).toBe(100);
      expect(result.summary.successRate).toBe(90);
      expect(result.summary.durationMinutes).toBe(12.5);
      expect(result.summary.totalReruns).toBe(9);
      expect(result.summary.bottleneckJob).toBe('slow-build');
    });

    it('identifies the slowest workflow', () => {
      const dashboard = new PipelineDashboardBuilder().build();
      const result = service.evaluate(dashboard);

      expect(result.summary.slowestWorkflow).toBe('test.yml');
    });
  });

  describe('duration bottleneck', () => {
    it('flags job that dominates total time as critical', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsTime([
          {
            job_name: 'heavy-job',
            workflow_name: 'ci.yml',
            value: 60,
            method: 'average',
            count: 20,
          },
          {
            job_name: 'light-job',
            workflow_name: 'ci.yml',
            value: 5,
            method: 'average',
            count: 20,
          },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'duration_top_job');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
      expect(signal!.title).toContain('dominates');
    });

    it('reports good when jobs are balanced', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsTime([
          { job_name: 'job-a', workflow_name: 'ci.yml', value: 10, method: 'average', count: 20 },
          { job_name: 'job-b', workflow_name: 'ci.yml', value: 10, method: 'average', count: 20 },
          { job_name: 'job-c', workflow_name: 'ci.yml', value: 10, method: 'average', count: 20 },
          { job_name: 'job-d', workflow_name: 'ci.yml', value: 10, method: 'average', count: 20 },
          { job_name: 'job-e', workflow_name: 'ci.yml', value: 10, method: 'average', count: 20 },
          { job_name: 'job-f', workflow_name: 'ci.yml', value: 10, method: 'average', count: 20 },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'duration_top_job');
      expect(signal!.severity).toBe('good');
      expect(signal!.title).toContain('No single job dominates');
    });
  });

  describe('stability bottleneck', () => {
    it('flags high failure rate as critical', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsSummary([
          {
            workflow_name: 'ci.yml',
            job_name: 'flaky-job',
            total_runs: 10,
            value: 5,
            method: 'average',
            success_count: 6,
            failure_count: 4,
            success_rate: 60,
            failure_rate: 40,
            rerun_count: 2,
          },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'stability_worst_job');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
      expect(signal!.description).toContain('40.');
    });

    it('reports good when all jobs have low failure rate', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsSummary([
          {
            workflow_name: 'ci.yml',
            job_name: 'stable-job',
            total_runs: 100,
            value: 5,
            method: 'average',
            success_count: 98,
            failure_count: 1,
            success_rate: 98,
            failure_rate: 1,
            rerun_count: 0,
          },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'stability_worst_job');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('rerun analysis', () => {
    it('flags high rerun ratio as critical', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsSummary([
          {
            workflow_name: 'ci.yml',
            job_name: 'test',
            total_runs: 10,
            value: 5,
            method: 'average',
            success_count: 8,
            failure_count: 1,
            success_rate: 80,
            failure_rate: 10,
            rerun_count: 5,
          },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'rerun_analysis');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
      expect(signal!.metrics).toHaveLength(4);
    });

    it('reports good when no reruns', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsSummary([
          {
            workflow_name: 'ci.yml',
            job_name: 'test',
            total_runs: 10,
            value: 5,
            method: 'average',
            success_count: 10,
            failure_count: 0,
            success_rate: 100,
            failure_rate: 0,
            rerun_count: 0,
          },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'rerun_analysis');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('slowest workflow', () => {
    it('flags outlier workflow as critical', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withRunsDuration([
          {
            workflow: 'fast-a.yml',
            value: 2,
            method: 'average',
            min_duration: 1,
            max_duration: 5,
            total_runs: 10,
          },
          {
            workflow: 'fast-b.yml',
            value: 3,
            method: 'average',
            min_duration: 1,
            max_duration: 6,
            total_runs: 10,
          },
          {
            workflow: 'slow.yml',
            value: 45,
            method: 'average',
            min_duration: 30,
            max_duration: 60,
            total_runs: 10,
          },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'slowest_workflow');
      expect(signal).toBeDefined();
      expect(signal!.severity).toBe('critical');
      expect(signal!.metrics.find((m) => m.label === 'Slowest workflow')?.value).toBe('slow.yml');
    });

    it('reports good when durations are balanced', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withRunsDuration([
          {
            workflow: 'a.yml',
            value: 10,
            method: 'average',
            min_duration: 5,
            max_duration: 15,
            total_runs: 10,
          },
          {
            workflow: 'b.yml',
            value: 12,
            method: 'average',
            min_duration: 6,
            max_duration: 18,
            total_runs: 10,
          },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'slowest_workflow');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('job overview', () => {
    it('computes failure rate from jobs_by_status', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsByStatus([
          { Status: 'success', Count: 80 },
          { Status: 'failure', Count: 20 },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'job_overview');
      expect(signal!.severity).toBe('critical');
      const failureMetric = signal!.metrics.find((m) => m.label === 'Failure rate');
      expect(failureMetric?.value).toBe('20.0%');
    });

    it('reports good when failure rate is low', () => {
      const dashboard = new PipelineDashboardBuilder()
        .withJobsByStatus([
          { Status: 'success', Count: 99 },
          { Status: 'failure', Count: 1 },
        ])
        .build();
      const result = service.evaluate(dashboard);

      const signal = result.signals.find((s) => s.id === 'job_overview');
      expect(signal!.severity).toBe('good');
    });
  });

  describe('empty data', () => {
    it('handles completely empty dashboard', () => {
      const dashboard = new PipelineDashboardBuilder().withEmpty().build();
      const result = service.evaluate(dashboard);

      expect(result.signals.length).toBeGreaterThan(0);
      expect(result.summary.totalRuns).toBe(0);
      expect(result.summary.bottleneckJob).toBeUndefined();
    });
  });
});
