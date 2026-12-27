import { describe, it, expect, vi } from 'vitest';
import {
  SonarqubeRepository,
  type SonarqubeComponentMeasure,
  type SonarqubeComponentTreeMeasure,
  type TimestampedStore,
} from '@smmachine/core';
import { SonarqubeEvaluationController } from '../src/controllers/sonarqube-evaluation.controller';
import { createEmptyRepository } from './helpers/empty-repository';

function makeQualityMeasures(): SonarqubeComponentMeasure {
  return {
    id: 'comp-1',
    key: 'test-project',
    name: 'Test Project',
    measures: [
      { metric: 'reliability_rating', value: '2', bestValue: false },
      { metric: 'security_rating', value: '1', bestValue: false },
      {
        metric: 'sqale_rating',
        value: '3',
        bestValue: false,
      },
      {
        metric: 'duplicated_lines_density',
        value: '4.5',
        bestValue: false,
      },
    ],
  };
}

function makeComponentTree(): SonarqubeComponentTreeMeasure[] {
  return [
    {
      key: 'file-a.ts',
      name: 'file-a.ts',
      measures: [
        {
          key: 'complexity',
          name: 'complexity',
          metric: 'complexity',
          value: '25',
          formatter: 'NUMBER',
        },
        {
          key: 'cognitive_complexity',
          name: 'cognitive_complexity',
          metric: 'cognitive_complexity',
          value: '15',
          formatter: 'NUMBER',
        },
        {
          key: 'ncloc',
          name: 'ncloc',
          metric: 'ncloc',
          value: '200',
          formatter: 'NUMBER',
        },
        {
          key: 'coverage',
          name: 'coverage',
          metric: 'coverage',
          value: '45',
          formatter: 'PERCENT',
        },
        {
          key: 'sqale_rating',
          name: 'sqale_rating',
          metric: 'sqale_rating',
          value: '3',
          formatter: 'RATING',
        },
      ],
    },
  ];
}

function makeController() {
  const mockRepo = new SonarqubeRepository(
    createEmptyRepository<TimestampedStore<SonarqubeComponentMeasure>>(),
    createEmptyRepository<TimestampedStore<SonarqubeComponentTreeMeasure[]>>()
  );
  const loadAll = vi.spyOn(mockRepo, 'loadAll').mockResolvedValue(makeQualityMeasures());
  vi.spyOn(mockRepo, 'loadComponentTree').mockResolvedValue(makeComponentTree());

  const controller = new SonarqubeEvaluationController(mockRepo);
  return { controller, mockRepo, loadAll };
}

describe('SonarqubeEvaluationController', () => {
  describe('evaluate', () => {
    it('returns evaluation with signals and summary', async () => {
      const { controller } = makeController();
      const result = await controller.evaluate();

      expect(result).toBeDefined();
      expect(result.generatedAt).toBeDefined();
      expect(Array.isArray(result.signals)).toBe(true);
      expect(result.signals.length).toBeGreaterThan(0);
      expect(result.summary).toBeDefined();
      expect(typeof result.summary.totalComponents).toBe('number');
    });

    it('passes ignore_files and include_files to loadComponentTree', async () => {
      const { controller, mockRepo } = makeController();

      await controller.evaluate('*.test.ts', 'src/**');

      expect(mockRepo.loadComponentTree).toHaveBeenCalledWith(
        expect.objectContaining({
          ignore_files: '*.test.ts',
          include_files: 'src/**',
        })
      );
    });

    it('passes remove_folders to loadComponentTree', async () => {
      const { controller, mockRepo } = makeController();

      await controller.evaluate(undefined, undefined, 'true');

      expect(mockRepo.loadComponentTree).toHaveBeenCalledWith(
        expect.objectContaining({ remove_folders: true })
      );
    });

    it('handles missing quality data gracefully', async () => {
      const { mockRepo, loadAll } = makeController();
      loadAll.mockResolvedValue(null);
      const controller = new SonarqubeEvaluationController(mockRepo);

      const result = await controller.evaluate();

      expect(result).toBeDefined();
      expect(result.summary.duplicationDensity).toBe(0);
    });

    it('returns signals with expected structure', async () => {
      const { controller } = makeController();
      const result = await controller.evaluate();

      for (const signal of result.signals) {
        expect(signal).toHaveProperty('id');
        expect(signal).toHaveProperty('title');
        expect(signal).toHaveProperty('description');
        expect(signal).toHaveProperty('severity');
        expect(signal).toHaveProperty('category');
        expect(signal).toHaveProperty('metrics');
        expect(Array.isArray(signal.metrics)).toBe(true);
        expect(['critical', 'warning', 'good']).toContain(signal.severity);
      }
    });
  });
});
