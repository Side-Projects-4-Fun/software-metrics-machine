import { describe, it, expect, vi } from 'vitest';
import { PipelineImplementation, type PipelinesRepository } from '@smmachine/core';
import {
  PipelineDashboardBuilder,
  PipelineDashboardSummaryBuilder,
} from '@smmachine/core/test/domain/evaluation-builders';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';
import { Logger } from '@smmachine/utils';
import { PipelineEvaluationController } from '../src/controllers/pipeline-evaluation.controller';

function createController() {
  const mockDashboard = new PipelineDashboardBuilder()
    .withSummary(
      new PipelineDashboardSummaryBuilder()
        .withTotalRuns(10)
        .withSuccessfulRuns(9)
        .withFailedRuns(1)
        .withCancelledRuns(0)
        .withSkippedRuns(0)
        .withTimedOutRuns(0)
        .withSuccessRate(90)
        .withValue(10)
        .withMethod('average')
        .build()
    )
    .withJobsByStatus([
      { Status: 'success', Count: 9 },
      { Status: 'failure', Count: 1 },
    ])
    .withRunsDuration([
      {
        workflow: 'ci.yml',
        value: 10,
        method: 'average',
        min_duration: 5,
        max_duration: 20,
        total_runs: 10,
      },
    ])
    .withJobsTime([{ job_name: 'build', value: 8, method: 'average', count: 10 }])
    .withJobsSummary([
      {
        workflow_name: 'ci.yml',
        job_name: 'build',
        total_runs: 10,
        value: 8,
        method: 'average',
        success_count: 9,
        failure_count: 1,
        success_rate: 90,
        failure_rate: 10,
        rerun_count: 0,
      },
    ])
    .withJobsDurationByWorkflow([{ workflow: 'ci.yml', jobs: { build: 8 } }])
    .build();
  const pipelinesRepo: PipelinesRepository = {
    loadPipelines: vi.fn().mockResolvedValue([]),
    loadPipelineJobs: vi.fn().mockResolvedValue([]),
  };
  const mockPipelineImpl = new PipelineImplementation(
    pipelinesRepo,
    [],
    new Logger('test'),
    new TimeZoneProvider('UTC')
  );
  vi.spyOn(mockPipelineImpl, 'dashboard').mockResolvedValue(mockDashboard);

  const controller = new PipelineEvaluationController(mockPipelineImpl);
  return { controller, mockPipelineImpl, mockDashboard };
}

describe('PipelineEvaluationController', () => {
  describe('evaluate', () => {
    it('delegates to pipelineImpl.dashboard with correct filters', async () => {
      const { controller, mockPipelineImpl } = createController();

      await controller.evaluate(
        '2025-01-01',
        '2025-01-31',
        '.github/workflows/ci.yml',
        undefined,
        undefined,
        'main',
        undefined,
        undefined,
        undefined,
        'exclude',
        'include',
        'average'
      );

      expect(mockPipelineImpl.dashboard).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: '2025-01-01',
          endDate: '2025-01-31',
          workflowPath: '.github/workflows/ci.yml',
          targetBranch: 'main',
          cleaning: expect.objectContaining({
            weekends: 'exclude',
            outlierMode: 'include',
          }),
          method: 'average',
        })
      );
    });

    it('returns evaluation with signals and summary', async () => {
      const { controller } = createController();
      const result = await controller.evaluate();

      expect(result).toBeDefined();
      expect(result.generatedAt).toBeDefined();
      expect(Array.isArray(result.signals)).toBe(true);
      expect(result.signals.length).toBeGreaterThan(0);
      expect(result.summary).toBeDefined();
      expect(result.summary.totalRuns).toBe(10);
    });

    it('passes default cleaning options when no params provided', async () => {
      const { controller, mockPipelineImpl } = createController();

      await controller.evaluate();

      expect(mockPipelineImpl.dashboard).toHaveBeenCalledWith(
        expect.objectContaining({
          cleaning: expect.objectContaining({
            weekends: 'include',
            outlierMode: 'include',
          }),
          method: 'average',
        })
      );
    });

    it('passes status and conclusion filters through', async () => {
      const { controller, mockPipelineImpl } = createController();

      await controller.evaluate(
        undefined,
        undefined,
        undefined,
        'completed',
        'success',
        undefined,
        undefined,
        undefined,
        'push'
      );

      expect(mockPipelineImpl.dashboard).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'completed',
          conclusion: 'success',
          event: 'push',
        })
      );
    });
  });
});
