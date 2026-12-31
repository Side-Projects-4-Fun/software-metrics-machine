import { describe, expect, it } from 'vitest';
import { ResponseCache } from '../src/cache/response-cache';

describe('ResponseCache', () => {
  it('returns a stored value before the TTL expires', () => {
    let now = 1_000;
    const cache = new ResponseCache<string>({ now: () => now });

    cache.set('key', 'value', 60);

    expect(cache.get('key')).toBe('value');
  });

  it('expires an entry once the TTL elapses', () => {
    let now = 1_000;
    const cache = new ResponseCache<string>({ now: () => now });

    cache.set('key', 'value', 60);
    now += 60_000;

    expect(cache.get('key')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('returns undefined for unknown keys', () => {
    const cache = new ResponseCache<string>();

    expect(cache.get('missing')).toBeUndefined();
  });

  it('does not store entries when the TTL is zero or negative', () => {
    const cache = new ResponseCache<string>();

    cache.set('zero', 'value', 0);
    cache.set('negative', 'value', -10);

    expect(cache.size).toBe(0);
  });

  it('evicts the least recently used entry when the capacity is exceeded', () => {
    let now = 1_000;
    const cache = new ResponseCache<string>({ maxEntries: 2, now: () => now });

    cache.set('a', 'first', 60);
    cache.set('b', 'second', 60);
    cache.get('a');
    cache.set('c', 'third', 60);

    expect(cache.size).toBe(2);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe('first');
    expect(cache.get('c')).toBe('third');
  });

  it('clears all entries', () => {
    const cache = new ResponseCache<string>();

    cache.set('a', 'first', 60);
    cache.set('b', 'second', 60);
    cache.clear();

    expect(cache.size).toBe(0);
    expect(cache.get('a')).toBeUndefined();
  });
});
