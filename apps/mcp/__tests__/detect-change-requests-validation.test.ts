import { describe, expect, it } from 'vitest';
import {
  buildDetectChangeRequestsInputSchema,
  parseDetectChangeRequestsArguments,
} from '../src/validation';

describe('parseDetectChangeRequestsArguments', () => {
  it('parses detector and change request filters', () => {
    const parsed = parseDetectChangeRequestsArguments({
      project: 'owner/repo',
      timezone: 'Europe/Madrid',
      detector: 'test-file-review-comments',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      authors: 'alice,bob',
      excludeAuthors: 'bot',
      excludeCommenters: 'ci',
      labels: 'feature',
      status: 'merged',
      rawFilters: 'state=merged',
      filter: 'review-filter',
      weekends: 'exclude',
      outlierMode: 'flag',
    });

    expect(parsed).toMatchObject({
      project: 'owner/repo',
      timezone: 'Europe/Madrid',
      detector: 'test-file-review-comments',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      authors: 'alice,bob',
      excludeAuthors: 'bot',
      excludeCommenters: 'ci',
      labels: 'feature',
      status: 'merged',
      rawFilters: 'state=merged',
      filter: 'review-filter',
      weekends: 'exclude',
      outlierMode: 'flag',
    });
  });

  it('returns an empty object for non-object input', () => {
    expect(parseDetectChangeRequestsArguments(undefined)).toEqual({});
  });
});

describe('buildDetectChangeRequestsInputSchema', () => {
  it('exposes the detector and change request filters', () => {
    const schema = buildDetectChangeRequestsInputSchema('Change request detector filters.');
    const properties = schema.properties as Record<string, Record<string, unknown>>;

    expect(schema).toMatchObject({
      type: 'object',
      description: 'Change request detector filters.',
      additionalProperties: false,
    });
    expect(properties.detector.enum).toEqual(['test-file-review-comments']);
    expect(properties.startDate).toEqual({ type: 'string', description: expect.any(String) });
    expect(properties.status).toEqual({ type: 'string', description: expect.any(String) });
    expect(properties.rawFilters).toEqual({ type: 'string', description: expect.any(String) });
  });
});
