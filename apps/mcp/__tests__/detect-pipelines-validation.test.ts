import { describe, expect, it } from 'vitest';
import { buildDetectPipelinesInputSchema, parseDetectPipelinesArguments } from '../src/validation';

describe('parseDetectPipelinesArguments', () => {
  it('parses detector filters', () => {
    const parsed = parseDetectPipelinesArguments({
      project: 'owner/repo',
      timezone: 'Europe/Madrid',
      detector: 'flaky-tests',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      event: 'push,pull_request',
      minRuns: 3,
      minFailureRate: 0.25,
      minCoverage: 0.75,
    });

    expect(parsed.project).toBe('owner/repo');
    expect(parsed.timezone).toBe('Europe/Madrid');
    expect(parsed.detector).toBe('flaky-tests');
    expect(parsed.startDate).toBe('2026-01-01');
    expect(parsed.endDate).toBe('2026-01-31');
    expect(parsed.event).toBe('push,pull_request');
    expect(parsed.minRuns).toBe(3);
    expect(parsed.minFailureRate).toBe(0.25);
    expect(parsed.minCoverage).toBe(0.75);
  });

  it('ignores a non-numeric minRuns', () => {
    const parsed = parseDetectPipelinesArguments({ minRuns: 'many' });

    expect(parsed.minRuns).toBeUndefined();
  });

  it('returns an empty object for non-object input', () => {
    expect(parseDetectPipelinesArguments(undefined)).toEqual({});
  });
});

describe('buildDetectPipelinesInputSchema', () => {
  it('exposes the detector and filter properties', () => {
    const schema = buildDetectPipelinesInputSchema('Pipeline detector filters.');

    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: {
        project: { type: 'string' },
        timezone: { type: 'string' },
        detector: {
          type: 'string',
          enum: [
            'flaky-tests',
            'test-failure-rate',
            'test-suite-duration',
            'test-suite-continuity',
            'integration-test-executions',
          ],
        },
        startDate: { type: 'string' },
        endDate: { type: 'string' },
        event: { type: 'string' },
        minRuns: { type: 'number' },
        minFailureRate: { type: 'number' },
        minCoverage: { type: 'number' },
      },
    });
  });
});
