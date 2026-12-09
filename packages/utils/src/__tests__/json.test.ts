import { describe, it, expect } from 'vitest';
import { asJsonString, parseJson, safeJsonStringify } from '../json';

describe('asJsonString', () => {
  it('serializes an object with two-space indentation', () => {
    expect(asJsonString({ name: 'smm', version: 2 })).toBe(
      '{\n  "name": "smm",\n  "version": 2\n}'
    );
  });

  it('preserves nested arrays and objects', () => {
    expect(asJsonString({ items: [{ id: 1 }] })).toBe(
      '{\n  "items": [\n    {\n      "id": 1\n    }\n  ]\n}'
    );
  });

  it('converts positive Infinity to null', () => {
    expect(asJsonString({ value: Number.POSITIVE_INFINITY })).toBe('{\n  "value": null\n}');
  });

  it('converts negative Infinity to null', () => {
    expect(asJsonString({ value: Number.NEGATIVE_INFINITY })).toBe('{\n  "value": null\n}');
  });

  it('converts NaN to null', () => {
    expect(asJsonString({ value: Number.NaN })).toBe('{\n  "value": null\n}');
  });

  it('keeps finite numbers intact', () => {
    expect(asJsonString({ a: 0, b: -1.5 })).toBe('{\n  "a": 0,\n  "b": -1.5\n}');
  });

  it('leaves string values intact', () => {
    expect(asJsonString('hello')).toBe('"hello"');
    expect(asJsonString({ value: 'not a number' })).toBe('{\n  "value": "not a number"\n}');
  });

  it('serializes a bare null', () => {
    expect(asJsonString(null)).toBe('null');
  });

  it('serializes booleans', () => {
    expect(asJsonString(true)).toBe('true');
    expect(asJsonString(false)).toBe('false');
  });
});

describe('parseJson', () => {
  it('parses an object', () => {
    expect(parseJson<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
  });

  it('parses an array', () => {
    expect(parseJson<number[]>('[1,2,3]')).toEqual([1, 2, 3]);
  });

  it('parses primitives', () => {
    expect(parseJson<number>('42')).toBe(42);
    expect(parseJson<string>('"text"')).toBe('text');
    expect(parseJson<boolean>('false')).toBe(false);
    expect(parseJson<null>('null')).toBeNull();
  });

  it('throws with a descriptive prefix for invalid JSON', () => {
    expect(() => parseJson('{invalid')).toThrow(/^Failed to parse JSON: /);
  });

  it('includes the underlying parse error in the message', () => {
    expect(() => parseJson('{invalid')).toThrow(/Failed to parse JSON: .+/);
  });
});

describe('safeJsonStringify', () => {
  it('stringifies an object with two-space indentation', () => {
    expect(safeJsonStringify({ a: 1 })).toBe('{\n  "a": 1\n}');
  });

  it('preserves nested structures', () => {
    expect(safeJsonStringify({ items: [1, 2] })).toBe('{\n  "items": [\n    1,\n    2\n  ]\n}');
  });

  it('returns the fallback error payload for circular structures', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    const parsed = JSON.parse(safeJsonStringify(circular));

    expect(parsed.error).toBe('Failed to serialize');
    expect(parsed.message).toContain('circular');
  });
});
