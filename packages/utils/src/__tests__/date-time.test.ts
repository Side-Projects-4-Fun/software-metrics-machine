import { describe, it, expect } from 'vitest';
import { findLatestDate } from '../date-time';

const LARGE_DATASET_SIZE = 1_000_000;

describe('findLatestDate', () => {
  it('returns the epoch when every value is empty', () => {
    expect(findLatestDate([null, undefined, ''])).toBe(new Date(0).toISOString());
  });

  it('returns the latest date among the provided values', () => {
    expect(findLatestDate(['2026-05-05T00:02:00.000Z', '2026-06-01T00:00:00.000Z', null])).toBe(
      '2026-06-01T00:00:00.000Z'
    );
  });

  it('ignores unparseable dates instead of returning an invalid date', () => {
    expect(findLatestDate(['not-a-date', '2026-05-05T00:02:00.000Z'])).toBe(
      '2026-05-05T00:02:00.000Z'
    );
  });

  it('handles a dataset of one million dates without overflowing the call stack', () => {
    const dates = new Array<string>(LARGE_DATASET_SIZE).fill('2026-05-05T00:02:00.000Z');
    dates.push('2026-06-01T00:00:00.000Z');

    expect(findLatestDate(dates)).toBe('2026-06-01T00:00:00.000Z');
  });
});
