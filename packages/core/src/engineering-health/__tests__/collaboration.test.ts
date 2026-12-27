import { describe, expect, it, vi } from 'vitest';
import { ReviewParticipationMetric, ReviewTimeMetric } from '../adapters/collaboration';
import { buildEngineeringHealthDependencies } from './engineering-health-dependencies.builder';

describe('collaboration engineering health metrics', () => {
  it('forwards changeRequestLabels to review time change request filters', async () => {
    const dependencies = buildEngineeringHealthDependencies();
    const getReviewTime = vi
      .spyOn(dependencies.changeRequestsService, 'getReviewTime')
      .mockResolvedValue([
        { author: 'alice', value: 1.5, method: 'average' },
        { author: 'bob', value: 0.5, method: 'average' },
      ]);

    const metric = new ReviewTimeMetric(dependencies);

    await metric.calculate({
      startDate: '2026-07-01',
      endDate: '2026-07-31',
      changeRequestLabels: ['bug', 'frontend'],
      top: 10,
    });

    expect(getReviewTime).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: '2026-07-01',
        endDate: '2026-07-31',
        labels: ['bug', 'frontend'],
      }),
      10,
      'average'
    );
  });

  it('forwards changeRequestLabels to review participation change request filters', async () => {
    const dependencies = buildEngineeringHealthDependencies();
    const getCommentsByAuthor = vi
      .spyOn(dependencies.changeRequestsService, 'getCommentsByAuthor')
      .mockResolvedValue([
        { author: 'alice', count: 3 },
        { author: 'bob', count: 2 },
      ]);

    const metric = new ReviewParticipationMetric(dependencies);

    await metric.calculate({
      startDate: '2026-07-01',
      endDate: '2026-07-31',
      changeRequestLabels: ['bug'],
      top: 5,
    });

    expect(getCommentsByAuthor).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: '2026-07-01',
        endDate: '2026-07-31',
        labels: ['bug'],
      }),
      5
    );
  });

  it('requests every author for review time when no top limit is supplied', async () => {
    const dependencies = buildEngineeringHealthDependencies();
    const getReviewTime = vi
      .spyOn(dependencies.changeRequestsService, 'getReviewTime')
      .mockResolvedValue([
        { author: 'alice', value: 1.5, method: 'average' },
        { author: 'bob', value: 0.5, method: 'average' },
      ]);

    const metric = new ReviewTimeMetric(dependencies);

    await metric.calculate({
      startDate: '2026-07-01',
      endDate: '2026-07-31',
    });

    expect(getReviewTime).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: '2026-07-01',
        endDate: '2026-07-31',
      }),
      undefined,
      'average'
    );
  });

  it('requests every reviewer for review participation when no top limit is supplied', async () => {
    const dependencies = buildEngineeringHealthDependencies();
    const getCommentsByAuthor = vi
      .spyOn(dependencies.changeRequestsService, 'getCommentsByAuthor')
      .mockResolvedValue([
        { author: 'alice', count: 3 },
        { author: 'bob', count: 2 },
      ]);

    const metric = new ReviewParticipationMetric(dependencies);

    await metric.calculate({
      startDate: '2026-07-01',
      endDate: '2026-07-31',
    });

    expect(getCommentsByAuthor).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: '2026-07-01',
        endDate: '2026-07-31',
      }),
      undefined
    );
  });
});
