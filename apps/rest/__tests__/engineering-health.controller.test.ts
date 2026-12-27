import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi, type MockInstance } from 'vitest';
import { EngineeringHealthOrchestrator, EngineeringHealthRegistry } from '@smmachine/core';
import { EngineeringHealthController } from '../src/controllers/engineering-health.controller';

function createController(): {
  controller: EngineeringHealthController;
  evaluate: MockInstance<EngineeringHealthOrchestrator['evaluate']>;
} {
  const orchestrator = new EngineeringHealthOrchestrator(new EngineeringHealthRegistry());
  const evaluate = vi.spyOn(orchestrator, 'evaluate').mockResolvedValue({
    generatedAt: '2026-07-18T00:00:00.000Z',
    evaluations: [],
  });

  return {
    controller: new EngineeringHealthController(orchestrator),
    evaluate,
  };
}

describe('EngineeringHealthController', () => {
  it('maps query parameters to orchestrator evaluate input', async () => {
    const { controller, evaluate } = createController();

    await controller.evaluate({
      metric: 'coverage,pipeline-duration',
      category: 'quality',
      start_date: '2026-07-01',
      end_date: '2026-07-31',
      compare_start_date: '2026-06-01',
      compare_end_date: '2026-06-30',
      change_request_labels: 'bug,frontend',
      raw_filters: 'status=success',
      period: 'month',
      weekends: 'exclude',
      outlier_mode: 'flag',
    });

    expect(evaluate).toHaveBeenCalledWith({
      metrics: ['coverage', 'pipeline-duration'],
      category: 'quality',
      current: {
        startDate: '2026-07-01',
        endDate: '2026-07-31',
        changeRequestLabels: 'bug,frontend',
        rawFilters: 'status=success',
        period: 'month',
        weekends: 'exclude',
        outlierMode: 'flag',
      },
      previous: {
        startDate: '2026-06-01',
        endDate: '2026-06-30',
        changeRequestLabels: 'bug,frontend',
        rawFilters: 'status=success',
        period: 'month',
        weekends: 'exclude',
        outlierMode: 'flag',
      },
    });
  });

  it('rejects a raw_filters query parameter that is not a single string', async () => {
    const { controller, evaluate } = createController();

    await expect(controller.evaluate({ raw_filters: ['status=success'] })).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('omits previous block when comparison dates are absent', async () => {
    const { controller, evaluate } = createController();

    await controller.evaluate({
      metric: 'pipeline-duration',
      start_date: '2026-07-01',
      end_date: '2026-07-31',
      period: 'week',
    });

    expect(evaluate).toHaveBeenCalledWith({
      metrics: ['pipeline-duration'],
      category: undefined,
      current: {
        startDate: '2026-07-01',
        endDate: '2026-07-31',
        changeRequestLabels: undefined,
        rawFilters: undefined,
        period: 'week',
        weekends: undefined,
        outlierMode: undefined,
      },
      previous: undefined,
    });
  });
});
