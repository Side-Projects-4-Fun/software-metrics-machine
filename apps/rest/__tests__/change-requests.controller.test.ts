import { describe, expect, it, vi } from 'vitest';
import {
  ChangeRequestFiltersRepository,
  DefaultChangeRequestsService,
  EnvironmentConfiguration,
  type ChangeRequestDescriptionQuality,
} from '@smmachine/core';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';
import { Logger } from '@smmachine/utils';
import { ChangeRequestsController } from '../src/controllers/change-requests.controller';

const descriptionQualityFixture: ChangeRequestDescriptionQuality = {
  totalChangeRequests: 2,
  withDescription: 1,
  missingDescription: 1,
  averageScore: 50,
  medianScore: 50,
  averageScoreWithDescription: 100,
  gradeDistribution: { excellent: 1, good: 0, fair: 0, poor: 0, missing: 1 },
  signalCoverage: [],
  byAuthor: [],
  lowestScoring: [],
  highestScoring: [],
};

const createMockChangeRequestsService = (
  methods: Partial<DefaultChangeRequestsService> = {}
): DefaultChangeRequestsService => {
  const service = new DefaultChangeRequestsService(
    { loadChangeRequestsWithFilters: vi.fn().mockResolvedValue([]) },
    new TimeZoneProvider('UTC'),
    new Logger('test')
  );
  service.getSummary = vi.fn();
  service.getThroughTime = vi.fn();
  service.getByAuthor = vi.fn();
  service.getReviewTime = vi.fn();
  service.getOpenTimeBy = vi.fn();
  service.getMetrics = vi.fn();
  service.getCommentsByAuthor = vi.fn();
  service.getFirstCommentTime = vi.fn();
  service.getDescriptionQuality = vi.fn();
  service.getMetricsByMonth = vi.fn();
  service.getMetricsByWeek = vi.fn();
  service.getLabelSummaries = vi.fn();
  Object.assign(service, methods);
  return service;
};

const createMockChangeRequestFiltersRepository = (): ChangeRequestFiltersRepository => {
  const configuration = new EnvironmentConfiguration({
    storeData: '/tmp',
    gitProvider: 'github',
    githubRepository: 'owner/repo',
  });
  const repository = new ChangeRequestFiltersRepository(configuration, new Logger('test'));
  repository.loadOptions = vi.fn().mockResolvedValue({
    authors: [],
    labels: [],
    commenters: [],
  });
  return repository;
};

const createController = (changeRequestsService?: Partial<DefaultChangeRequestsService>) => {
  const mockChangeRequestsService = createMockChangeRequestsService(changeRequestsService);
  const changeRequestFiltersRepository = createMockChangeRequestFiltersRepository();

  return {
    controller: new ChangeRequestsController(
      mockChangeRequestsService,
      changeRequestFiltersRepository
    ),
    mockChangeRequestsService,
    changeRequestFiltersRepository,
  };
};

describe('ChangeRequestsController', () => {
  it('should return labels with number of change requests associated', async () => {
    const { controller } = createController({
      getSummary: vi.fn().mockResolvedValue({
        result: {
          labels: [
            { label: 'dependencies', change_requests: 2 },
            { label: 'javascript', change_requests: 2 },
          ],
        },
      }),
    });

    const response = await controller.summary();

    expect(response.result.labels).toEqual([
      { label: 'dependencies', change_requests: 2 },
      { label: 'javascript', change_requests: 2 },
    ]);
  });

  it('aggregates change requests through time by day', async () => {
    const { controller } = createController({
      getThroughTime: vi.fn().mockResolvedValue([
        { date: '2026-01-05', kind: 'Opened', count: 2 },
        { date: '2026-01-05', kind: 'Closed', count: 0 },
        { date: '2026-01-06', kind: 'Opened', count: 0 },
        { date: '2026-01-06', kind: 'Closed', count: 1 },
        { date: '2026-01-12', kind: 'Opened', count: 0 },
        { date: '2026-01-12', kind: 'Closed', count: 1 },
      ]),
    });

    const response = await controller.throughTime(undefined, undefined, 'day');

    expect(response.result).toEqual([
      { date: '2026-01-05', kind: 'Opened', count: 2 },
      { date: '2026-01-05', kind: 'Closed', count: 0 },
      { date: '2026-01-06', kind: 'Opened', count: 0 },
      { date: '2026-01-06', kind: 'Closed', count: 1 },
      { date: '2026-01-12', kind: 'Opened', count: 0 },
      { date: '2026-01-12', kind: 'Closed', count: 1 },
    ]);
  });

  it('aggregates change requests through time by month', async () => {
    const { controller } = createController({
      getThroughTime: vi.fn().mockResolvedValue([
        { date: '2026-01', kind: 'Opened', count: 2 },
        { date: '2026-01', kind: 'Closed', count: 1 },
        { date: '2026-02', kind: 'Opened', count: 0 },
        { date: '2026-02', kind: 'Closed', count: 1 },
      ]),
    });

    const response = await controller.throughTime(undefined, undefined, 'month');

    expect(response.result).toEqual([
      { date: '2026-01', kind: 'Opened', count: 2 },
      { date: '2026-01', kind: 'Closed', count: 1 },
      { date: '2026-02', kind: 'Opened', count: 0 },
      { date: '2026-02', kind: 'Closed', count: 1 },
    ]);
  });

  it('aggregates open days by day', async () => {
    const { controller, mockChangeRequestsService } = createController({
      getOpenTimeBy: vi
        .fn()
        .mockResolvedValue([{ period: '2026-01-05', value: 1.5, method: 'average' }]),
    });

    const response = await controller.openTime(undefined, undefined, 'day');

    expect(response).toEqual([
      { period: '2026-01-05', value: 1.5, value_formatted: '1d 12h', method: 'average' },
    ]);
    expect(mockChangeRequestsService.getOpenTimeBy).toHaveBeenCalledWith(
      expect.objectContaining({ startDate: undefined, endDate: undefined }),
      'day',
      'average'
    );
  });

  describe('byAuthor', () => {
    it('uses the explicit top value when provided', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getByAuthor: vi.fn().mockResolvedValue([{ author: 'alice', count: 5 }]),
      });

      const response = await controller.byAuthor(undefined, undefined, undefined, '3');

      expect(response.result).toEqual([{ author: 'alice', count: 5 }]);
      expect(mockChangeRequestsService.getByAuthor).toHaveBeenCalledWith(expect.anything(), 3);
    });

    it('defaults top to 10 when omitted', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getByAuthor: vi.fn().mockResolvedValue([]),
      });

      await controller.byAuthor(undefined, undefined, undefined, undefined);

      expect(mockChangeRequestsService.getByAuthor).toHaveBeenCalledWith(expect.anything(), 10);
    });

    it('falls back to 10 when top is non-numeric', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getByAuthor: vi.fn().mockResolvedValue([]),
      });

      await controller.byAuthor(undefined, undefined, undefined, 'not-a-number');

      expect(mockChangeRequestsService.getByAuthor).toHaveBeenCalledWith(expect.anything(), 10);
    });
  });

  describe('reviewTime', () => {
    it('uses the explicit top value when provided', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getReviewTime: vi
          .fn()
          .mockResolvedValue([{ author: 'bob', value: 1.2, method: 'average' }]),
      });

      const response = await controller.reviewTime(undefined, undefined, undefined, '4');

      expect(response.result).toEqual([
        {
          author: 'bob',
          value: 1.2,
          value_formatted: '1d 4h',
          method: 'average',
        },
      ]);
      expect(mockChangeRequestsService.getReviewTime).toHaveBeenCalledWith(
        expect.anything(),
        4,
        'average'
      );
    });

    it('defaults top to 10 when omitted', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getReviewTime: vi.fn().mockResolvedValue([]),
      });

      await controller.reviewTime(undefined, undefined, undefined, undefined);

      expect(mockChangeRequestsService.getReviewTime).toHaveBeenCalledWith(
        expect.anything(),
        10,
        'average'
      );
    });

    it('falls back to 10 when top is non-numeric', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getReviewTime: vi.fn().mockResolvedValue([]),
      });

      await controller.reviewTime(undefined, undefined, undefined, 'nope');

      expect(mockChangeRequestsService.getReviewTime).toHaveBeenCalledWith(
        expect.anything(),
        10,
        'average'
      );
    });
  });

  describe('comments', () => {
    it('returns comments_count from service metrics', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getMetrics: vi.fn().mockResolvedValue({ comments: 3.5 }),
      });

      const response = await controller.comments();

      expect(response).toEqual({ comments_count: 3.5 });
      expect(mockChangeRequestsService.getMetrics).toHaveBeenCalledWith(
        expect.anything(),
        'average'
      );
    });
  });

  describe('commentsByAuthor', () => {
    it('uses the explicit top value when provided', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getCommentsByAuthor: vi.fn().mockResolvedValue([{ author: 'carol', count: 7 }]),
      });

      const response = await controller.commentsByAuthor(undefined, undefined, undefined, '5');

      expect(response.result).toEqual([{ author: 'carol', count: 7 }]);
      expect(mockChangeRequestsService.getCommentsByAuthor).toHaveBeenCalledWith(
        expect.anything(),
        5
      );
    });

    it('defaults top to 10 when omitted', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getCommentsByAuthor: vi.fn().mockResolvedValue([]),
      });

      await controller.commentsByAuthor(undefined, undefined, undefined, undefined);

      expect(mockChangeRequestsService.getCommentsByAuthor).toHaveBeenCalledWith(
        expect.anything(),
        10
      );
    });

    it('falls back to 10 when top is non-numeric', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getCommentsByAuthor: vi.fn().mockResolvedValue([]),
      });

      await controller.commentsByAuthor(undefined, undefined, undefined, 'bogus');

      expect(mockChangeRequestsService.getCommentsByAuthor).toHaveBeenCalledWith(
        expect.anything(),
        10
      );
    });
  });

  describe('firstCommentTime', () => {
    it('uses the explicit top value when provided', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getFirstCommentTime: vi
          .fn()
          .mockResolvedValue([
            { author: 'dave', value: 2.5, method: 'average', change_requests_with_comments: 4 },
          ]),
      });

      const response = await controller.firstCommentTime(undefined, undefined, undefined, '6');

      expect(response.result).toEqual([
        {
          author: 'dave',
          value: 2.5,
          value_formatted: '2h 30m',
          method: 'average',
          change_requests_with_comments: 4,
        },
      ]);
      expect(mockChangeRequestsService.getFirstCommentTime).toHaveBeenCalledWith(
        expect.anything(),
        6,
        'average'
      );
    });

    it('defaults top to 10 when omitted', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getFirstCommentTime: vi.fn().mockResolvedValue([]),
      });

      await controller.firstCommentTime(undefined, undefined, undefined, undefined);

      expect(mockChangeRequestsService.getFirstCommentTime).toHaveBeenCalledWith(
        expect.anything(),
        10,
        'average'
      );
    });

    it('falls back to 10 when top is non-numeric', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getFirstCommentTime: vi.fn().mockResolvedValue([]),
      });

      await controller.firstCommentTime(undefined, undefined, undefined, 'NaN-ish');

      expect(mockChangeRequestsService.getFirstCommentTime).toHaveBeenCalledWith(
        expect.anything(),
        10,
        'average'
      );
    });
  });

  describe('filterOptions', () => {
    it('delegates to changeRequestFiltersRepository.loadOptions without wrapping', async () => {
      const { controller, changeRequestFiltersRepository } = createController();

      const response = await controller.filterOptions();

      expect(changeRequestFiltersRepository.loadOptions).toHaveBeenCalled();

      expect(response).toEqual({ authors: [], labels: [], commenters: [] });
    });
  });

  describe('toFilters mapping', () => {
    it('maps query params to ChangeRequestFilters, renaming status to state', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getByAuthor: vi.fn().mockResolvedValue([]),
      });

      await controller.byAuthor(
        undefined,
        undefined,
        'feature',
        '10',
        'alice,bob',
        'carol',
        'dave',
        'open'
      );

      expect(mockChangeRequestsService.getByAuthor).toHaveBeenCalledWith(
        expect.objectContaining({
          authors: 'alice,bob',
          excludeAuthors: 'carol',
          excludeCommenters: 'dave',
          labels: 'feature',
          state: 'open',
        }),
        10
      );
    });

    it('maps theme_words to a numeric themeWords filter on the summary endpoint', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getSummary: vi.fn().mockResolvedValue({ result: {} }),
      });

      await controller.summary(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        '3'
      );

      expect(mockChangeRequestsService.getSummary).toHaveBeenCalledWith(
        expect.objectContaining({ themeWords: 3 })
      );
    });

    it('returns description quality and applies the top limit', async () => {
      const { controller, mockChangeRequestsService } = createController({
        getDescriptionQuality: vi.fn().mockResolvedValue(descriptionQualityFixture),
      });

      const response = await controller.descriptionQuality(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        '3'
      );

      expect(response.result.averageScore).toBe(50);
      expect(response.result.missingDescription).toBe(1);
      expect(mockChangeRequestsService.getDescriptionQuality).toHaveBeenCalledWith(
        expect.anything(),
        3
      );
    });
  });
});
