import { describe, expect, it, vi } from 'vitest';
import * as fc from 'fast-check';
import { ComplexityMetric, CoverageMetric, DuplicationMetric } from '../adapters/quality';
import type { EngineeringHealthDependencies } from '../dependencies';
import type { EngineeringHealthMetricValue } from '../types';
import type { SonarqubeComponentMeasure } from '../../providers/sonarqube/types';
import {
  SonarqubeComponentBuilder,
  SonarqubeComponentMeasureBuilder,
} from '../../test/sonarqube/sonarqube-builders';
import { buildEngineeringHealthDependencies } from './engineering-health-dependencies.builder';

/**
 * Property-based tests for the SonarQube quality adapters.
 *
 * Each adapter reduces a SonarQube measure payload to the numeric value of one
 * metric (complexity, coverage, or duplicated_lines_density). These properties
 * verify that each adapter looks up its correct metric key, parses numeric
 * string values, and reports null when the measure is absent.
 */

type QualityAdapter = ComplexityMetric | CoverageMetric | DuplicationMetric;
type QualityAdapterKind = 'complexity' | 'coverage' | 'duplication';

const ADAPTER_KEYS: Record<QualityAdapterKind, string> = {
  complexity: 'complexity',
  coverage: 'coverage',
  duplication: 'duplicated_lines_density',
};

const NOISE_METRICS = fc.constantFrom(
  'bugs',
  'ncloc',
  'code_smells',
  'reliability_rating',
  'sqale_rating',
  'security_rating'
);

const kindArbitrary = fc.constantFrom<QualityAdapterKind>('complexity', 'coverage', 'duplication');

function buildDependencies(
  payload: SonarqubeComponentMeasure | null
): EngineeringHealthDependencies {
  const dependencies = buildEngineeringHealthDependencies();
  vi.spyOn(dependencies.sonarQubeService, 'getQualityMetrics').mockResolvedValue(payload);
  return dependencies;
}

function buildAdapter(
  kind: QualityAdapterKind,
  payload: SonarqubeComponentMeasure | null
): QualityAdapter {
  const dependencies = buildDependencies(payload);
  if (kind === 'complexity') {
    return new ComplexityMetric(dependencies);
  }
  if (kind === 'coverage') {
    return new CoverageMetric(dependencies);
  }
  return new DuplicationMetric(dependencies);
}

function requireNumber(value: number | null): number {
  if (value === null) {
    throw new Error('expected a numeric metric value');
  }
  return value;
}

async function calculate(
  kind: QualityAdapterKind,
  payload: SonarqubeComponentMeasure | null
): Promise<EngineeringHealthMetricValue> {
  return buildAdapter(kind, payload).calculate({});
}

describe('SonarQube quality adapters — semantic oracles', () => {
  it('extracts the numeric value of its own metric from a payload with noise', async () => {
    await fc.assert(
      fc.asyncProperty(
        kindArbitrary,
        fc.integer({ min: 0, max: 1000 }),
        fc.array(fc.record({ metric: NOISE_METRICS, value: fc.integer({ min: 0, max: 1000 }) })),
        async (kind, targetValue, noise) => {
          const payload = new SonarqubeComponentMeasureBuilder()
            .withId('project')
            .withKey('project')
            .withName('project')
            .withMeasures([
              ...noise.map((measure) =>
                new SonarqubeComponentBuilder()
                  .withMetric(measure.metric)
                  .withValue(measure.value)
                  .build()
              ),
              new SonarqubeComponentBuilder()
                .withMetric(ADAPTER_KEYS[kind])
                .withValue(targetValue)
                .build(),
            ])
            .build();

          const result = await calculate(kind, payload);

          expect(requireNumber(result.value)).toBe(targetValue);
        }
      )
    );
  });

  it('parses a numeric string measure value', async () => {
    await fc.assert(
      fc.asyncProperty(
        kindArbitrary,
        fc.integer({ min: 0, max: 1000 }),
        async (kind, targetValue) => {
          const payload = new SonarqubeComponentMeasureBuilder()
            .withId('project')
            .withKey('project')
            .withName('project')
            .withMeasures([
              new SonarqubeComponentBuilder()
                .withMetric(ADAPTER_KEYS[kind])
                .withValue(String(targetValue))
                .build(),
            ])
            .build();

          const result = await calculate(kind, payload);

          expect(requireNumber(result.value)).toBe(targetValue);
        }
      )
    );
  });

  it('reports null when its metric is absent', async () => {
    await fc.assert(
      fc.asyncProperty(
        kindArbitrary,
        fc.array(fc.record({ metric: NOISE_METRICS, value: fc.integer({ min: 0, max: 1000 }) })),
        async (kind, noise) => {
          const payload = new SonarqubeComponentMeasureBuilder()
            .withId('project')
            .withKey('project')
            .withName('project')
            .withMeasures(
              noise.map((measure) =>
                new SonarqubeComponentBuilder()
                  .withMetric(measure.metric)
                  .withValue(measure.value)
                  .build()
              )
            )
            .build();

          const result = await calculate(kind, payload);

          expect(result.value).toBeNull();
        }
      )
    );
  });
});
