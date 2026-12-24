import { describe, expect, it } from 'vitest';
import { buildDetectCodeInputSchema, parseDetectCodeArguments } from '../src/validation';

describe('parseDetectCodeArguments', () => {
  it('parses detector, language and framework filters', () => {
    const parsed = parseDetectCodeArguments({
      project: 'owner/repo',
      timezone: 'Europe/Madrid',
      detector: 'test-smells',
      language: 'TypeScript',
      framework: 'Jest',
    });

    expect(parsed).toMatchObject({
      project: 'owner/repo',
      timezone: 'Europe/Madrid',
      detector: 'test-smells',
      language: 'typescript',
      framework: 'jest',
    });
  });

  it('returns an empty object for non-object input', () => {
    expect(parseDetectCodeArguments(undefined)).toEqual({});
  });

  it('parses detector pattern filters', () => {
    const parsed = parseDetectCodeArguments({
      detector: 'one-to-one-test-files',
      includePatterns: 'src/**',
      ignorePatterns: '**/legacy/**',
    });

    expect(parsed.detector).toBe('one-to-one-test-files');
    expect(parsed.includePatterns).toBe('src/**');
    expect(parsed.ignorePatterns).toBe('**/legacy/**');
  });

  it('rejects an unsupported language', () => {
    expect(() => parseDetectCodeArguments({ language: 'ruby' })).toThrow(
      'language must be one of: csharp, java, javascript, typescript, python'
    );
  });

  it('rejects an unsupported framework', () => {
    expect(() => parseDetectCodeArguments({ framework: 'mocha' })).toThrow(
      'framework must be one of: xunit, junit, jest, pytest, unittest'
    );
  });
});

describe('buildDetectCodeInputSchema', () => {
  it('exposes the test-smells detector and language/framework enums', () => {
    const schema = buildDetectCodeInputSchema('Code detector filters.');
    const properties = schema.properties as Record<string, Record<string, unknown>>;

    expect(properties.detector.enum).toEqual(['test-smells', 'one-to-one-test-files']);
    expect(properties.includePatterns).toEqual({
      type: 'string',
      description: 'Optional comma or newline separated file patterns to include.',
    });
    expect(properties.ignorePatterns).toEqual({
      type: 'string',
      description: 'Optional comma or newline separated file patterns to ignore.',
    });
    expect(properties.language.enum).toEqual([
      'csharp',
      'java',
      'javascript',
      'typescript',
      'python',
    ]);
    expect(properties.framework.enum).toEqual(['xunit', 'junit', 'jest', 'pytest', 'unittest']);
  });
});
