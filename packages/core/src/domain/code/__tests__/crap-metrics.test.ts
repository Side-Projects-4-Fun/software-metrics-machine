import { describe, expect, it } from 'vitest';
import { toCrapMetrics } from '../code-evaluation-service';

describe('toCrapMetrics', () => {
  it('maps file components to CRAP entries with a rounded score', () => {
    const entries = toCrapMetrics([
      {
        key: 'src/a.ts',
        name: 'src/a.ts',
        type: 'FIL',
        qualifier: 'FIL',
        measures: [
          { metric: 'complexity', name: 'complexity', value: '10' },
          { metric: 'coverage', name: 'coverage', value: '90' },
        ],
      },
    ]);

    expect(entries).toEqual([{ name: 'src/a.ts', complexity: 10, coverage: 90, crap: 10.1 }]);
  });

  it('excludes directory components by type or qualifier', () => {
    const entries = toCrapMetrics([
      {
        key: 'src',
        name: 'src',
        type: 'DIR',
        measures: [{ metric: 'complexity', value: '10' }],
      },
      {
        key: 'src/nested',
        name: 'src/nested',
        qualifier: 'DIR',
        measures: [{ metric: 'complexity', value: '10' }],
      },
    ]);

    expect(entries).toEqual([]);
  });

  it('keeps file components without an explicit type', () => {
    const entries = toCrapMetrics([
      {
        key: 'src/a.ts',
        name: 'src/a.ts',
        measures: [{ metric: 'complexity', value: '5' }],
      },
    ]);

    expect(entries).toEqual([{ name: 'src/a.ts', complexity: 5, coverage: 0, crap: 30 }]);
  });

  it('drops components without complexity', () => {
    const entries = toCrapMetrics([
      {
        key: 'src/empty.ts',
        name: 'src/empty.ts',
        type: 'FIL',
        measures: [{ metric: 'coverage', value: '80' }],
      },
    ]);

    expect(entries).toEqual([]);
  });

  it('clamps coverage to the 0-100 range', () => {
    const entries = toCrapMetrics([
      {
        key: 'src/a.ts',
        name: 'src/a.ts',
        type: 'FIL',
        measures: [
          { metric: 'complexity', value: '12' },
          { metric: 'coverage', value: '150' },
        ],
      },
    ]);

    expect(entries).toEqual([{ name: 'src/a.ts', complexity: 12, coverage: 150, crap: 12 }]);
  });

  it('falls back to the component key when the name is empty', () => {
    const entries = toCrapMetrics([
      {
        key: 'src/a.ts',
        name: '',
        type: 'FIL',
        measures: [{ metric: 'complexity', value: '4' }],
      },
    ]);

    expect(entries).toEqual([{ name: 'src/a.ts', complexity: 4, coverage: 0, crap: 20 }]);
  });

  it('reads measures identified by key when stored from the SonarQube component tree', () => {
    const entries = toCrapMetrics([
      {
        key: 'src/a.ts',
        name: 'src/a.ts',
        type: 'FIL',
        measures: [
          { key: 'complexity', value: '10' },
          { key: 'coverage', value: '90' },
        ],
      },
    ]);

    expect(entries).toEqual([{ name: 'src/a.ts', complexity: 10, coverage: 90, crap: 10.1 }]);
  });
});
