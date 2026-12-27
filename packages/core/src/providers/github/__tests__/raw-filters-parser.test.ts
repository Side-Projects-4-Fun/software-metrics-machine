import { describe, expect, it } from 'vitest';
import { RawFiltersParser } from '../raw-filters-parser';

describe('RawFiltersParser', () => {
  it('parses comma-separated raw filter entries', () => {
    const parser = new RawFiltersParser();

    expect(parser.parse('status=success,branch=main')).toEqual({
      status: 'success',
      branch: 'main',
    });
  });

  it('ignores raw filters that are not strings', () => {
    const parser = new RawFiltersParser();

    expect(parser.parse(['status=success'])).toEqual({});
    expect(parser.parse({ status: 'success' })).toEqual({});
    expect(parser.parse(42)).toEqual({});
  });
});
