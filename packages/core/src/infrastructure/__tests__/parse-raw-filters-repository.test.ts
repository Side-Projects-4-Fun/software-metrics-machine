import { describe, expect, it } from 'vitest';
import { ParseRawFiltersRepository, type RawFilter } from '../parse-raw-filters-repository';

class TestParseRawFiltersRepository extends ParseRawFiltersRepository {
  parse(rawFilters?: unknown): RawFilter[] {
    return this.parseRawFilters(rawFilters);
  }
}

describe('ParseRawFiltersRepository', () => {
  it('parses pipe-separated raw filter entries', () => {
    const repository = new TestParseRawFiltersRepository();

    expect(repository.parse('author.login=alice,bob|title=Keep this change request')).toEqual([
      { key: 'author.login', values: ['alice', 'bob'] },
      { key: 'title', values: ['Keep this change request'] },
    ]);
  });

  it('ignores raw filters that are not strings', () => {
    const repository = new TestParseRawFiltersRepository();

    expect(repository.parse(['status=success'])).toEqual([]);
    expect(repository.parse({ status: 'success' })).toEqual([]);
    expect(repository.parse(42)).toEqual([]);
  });
});
