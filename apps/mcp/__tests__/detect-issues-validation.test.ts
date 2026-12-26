import { describe, expect, it } from 'vitest';
import { buildDetectIssuesInputSchema, parseDetectIssuesArguments } from '../src/validation';

describe('parseDetectIssuesArguments', () => {
  it('parses detector and issue filters', () => {
    const parsed = parseDetectIssuesArguments({
      project: 'owner/repo',
      timezone: 'Europe/Madrid',
      detector: 'bdd-style',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'open',
      labels: 'bug,frontend',
    });

    expect(parsed.project).toBe('owner/repo');
    expect(parsed.timezone).toBe('Europe/Madrid');
    expect(parsed.detector).toBe('bdd-style');
    expect(parsed.startDate).toBe('2026-01-01');
    expect(parsed.endDate).toBe('2026-01-31');
    expect(parsed.status).toBe('open');
    expect(parsed.labels).toBe('bug,frontend');
  });

  it('returns an empty object for non-object input', () => {
    expect(parseDetectIssuesArguments(undefined)).toEqual({});
  });

  it('parses the commit-ticket-linkage detector', () => {
    const parsed = parseDetectIssuesArguments({
      project: 'owner/repo',
      detector: 'commit-ticket-linkage',
    });

    expect(parsed.project).toBe('owner/repo');
    expect(parsed.detector).toBe('commit-ticket-linkage');
  });

  it('parses the spike-proportion detector', () => {
    const parsed = parseDetectIssuesArguments({
      project: 'owner/repo',
      detector: 'spike-proportion',
    });

    expect(parsed.project).toBe('owner/repo');
    expect(parsed.detector).toBe('spike-proportion');
  });

  it('parses the bug-ratio detector', () => {
    const parsed = parseDetectIssuesArguments({
      project: 'owner/repo',
      detector: 'bug-ratio',
      labels: 'bug',
    });

    expect(parsed.project).toBe('owner/repo');
    expect(parsed.detector).toBe('bug-ratio');
    expect(parsed.labels).toBe('bug');
  });

  it('parses the scope-updates detector', () => {
    const parsed = parseDetectIssuesArguments({
      project: 'owner/repo',
      detector: 'scope-updates',
      startDate: '2026-01-01',
    });

    expect(parsed.project).toBe('owner/repo');
    expect(parsed.detector).toBe('scope-updates');
    expect(parsed.startDate).toBe('2026-01-01');
  });
});

describe('buildDetectIssuesInputSchema', () => {
  it('exposes the detector and issue filters', () => {
    const schema = buildDetectIssuesInputSchema('Issue detector filters.');

    expect(schema).toMatchObject({
      type: 'object',
      additionalProperties: false,
      properties: {
        project: { type: 'string' },
        timezone: { type: 'string' },
        detector: {
          type: 'string',
          enum: [
            'bdd-style',
            'author-proportion',
            'spike-proportion',
            'bug-ratio',
            'scope-updates',
            'commit-ticket-linkage',
          ],
        },
        startDate: { type: 'string' },
        endDate: { type: 'string' },
        status: { type: 'string' },
        labels: { type: 'string' },
      },
    });
  });
});
