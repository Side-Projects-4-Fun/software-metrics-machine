import { describe, it, expect, vi } from 'vitest';
import {
  SonarqubeRepository,
  type SonarqubeComponentMeasure,
  type SonarqubeComponentTreeMeasure,
  type TimestampedStore,
} from '@smmachine/core';
import {
  CodeMetricBuilder,
  SonarqubeComponentBuilder,
  SonarqubeComponentMeasureBuilder,
  SonarqubeComponentTreeMeasureBuilder,
} from '@smmachine/core/test/sonarqube/sonarqube-builders';
import { SonarqubeEvaluationController } from '../src/controllers/sonarqube-evaluation.controller';
import { createEmptyRepository } from './helpers/empty-repository';

function makeController() {
  const mockRepo = new SonarqubeRepository(
    createEmptyRepository<TimestampedStore<SonarqubeComponentMeasure>>(),
    createEmptyRepository<TimestampedStore<SonarqubeComponentTreeMeasure[]>>()
  );
  const loadAll = vi.spyOn(mockRepo, 'loadAll').mockResolvedValue(
    new SonarqubeComponentMeasureBuilder()
      .withId('comp-1')
      .withKey('test-project')
      .withName('Test Project')
      .withMeasures([
        new SonarqubeComponentBuilder()
          .withMetric('reliability_rating')
          .withValue('2')
          .withBestValue(false)
          .build(),
        new SonarqubeComponentBuilder()
          .withMetric('security_rating')
          .withValue('1')
          .withBestValue(false)
          .build(),
        new SonarqubeComponentBuilder()
          .withMetric('sqale_rating')
          .withValue('3')
          .withBestValue(false)
          .build(),
        new SonarqubeComponentBuilder()
          .withMetric('duplicated_lines_density')
          .withValue('4.5')
          .withBestValue(false)
          .build(),
      ])
      .build()
  );
  vi.spyOn(mockRepo, 'loadComponentTree').mockResolvedValue([
    new SonarqubeComponentTreeMeasureBuilder()
      .withKey('file-a.ts')
      .withName('file-a.ts')
      .withMeasures([
        new CodeMetricBuilder()
          .withKey('complexity')
          .withName('complexity')
          .withMetric('complexity')
          .withValue('25')
          .withFormatter('NUMBER')
          .build(),
        new CodeMetricBuilder()
          .withKey('cognitive_complexity')
          .withName('cognitive_complexity')
          .withMetric('cognitive_complexity')
          .withValue('15')
          .withFormatter('NUMBER')
          .build(),
        new CodeMetricBuilder()
          .withKey('ncloc')
          .withName('ncloc')
          .withMetric('ncloc')
          .withValue('200')
          .withFormatter('NUMBER')
          .build(),
        new CodeMetricBuilder()
          .withKey('coverage')
          .withName('coverage')
          .withMetric('coverage')
          .withValue('45')
          .withFormatter('PERCENT')
          .build(),
        new CodeMetricBuilder()
          .withKey('sqale_rating')
          .withName('sqale_rating')
          .withMetric('sqale_rating')
          .withValue('3')
          .withFormatter('RATING')
          .build(),
      ])
      .build(),
  ]);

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
