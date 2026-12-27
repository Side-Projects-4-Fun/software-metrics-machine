import { describe, expect, it, vi } from 'vitest';
import * as fc from 'fast-check';
import { ComplexityMetric, CoverageMetric, DuplicationMetric } from '../adapters/quality';
import type { EngineeringHealthDependencies } from '../dependencies';
import type { EngineeringHealthMetricValue } from '../types';
import type {
  SonarqubeComponent,
  SonarqubeComponentMeasure,
} from '../../providers/sonarqube/types';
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

function createMeasure(metric: string, value: string | number): SonarqubeComponent {
  const measure: SonarqubeComponent = {
    metric,
    value: typeof value === 'number' ? '' : value,
    bestValue: false,
  };
  if (typeof value === 'number') {
    Object.defineProperty(measure, 'value', { value, enumerable: true, configurable: true });
  }
  return measure;
}

function createPayload(measures: SonarqubeComponent[]): SonarqubeComponentMeasure {
  return {
    id: 'project',
    key: 'project',
    name: 'project',
    measures,
  };
}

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
          const payload = createPayload([
            ...noise.map((measure) => createMeasure(measure.metric, measure.value)),
            createMeasure(ADAPTER_KEYS[kind], targetValue),
          ]);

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
          const payload = createPayload([createMeasure(ADAPTER_KEYS[kind], String(targetValue))]);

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
          const payload = createPayload(
            noise.map((measure) => createMeasure(measure.metric, measure.value))
          );

          const result = await calculate(kind, payload);

          expect(result.value).toBeNull();
        }
      )
    );
  });
});
