import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryRepository } from '../../../test/repositories/in-memory-repository';
import { TestSmellRepository } from '../repositories/test-smells-repository';
import type { TestSmellFileAnalysis, TestSmellTimestampedStore } from '../types';
import { buildFileAnalysis } from './test-smells-test-data';

describe('TestSmellRepository', () => {
  let store: InMemoryRepository<TestSmellTimestampedStore<TestSmellFileAnalysis[]>>;
  let repository: TestSmellRepository;

  beforeEach(() => {
    store = new InMemoryRepository<TestSmellTimestampedStore<TestSmellFileAnalysis[]>>();
    repository = new TestSmellRepository(store);
  });

  it('returns an empty list when nothing was persisted', async () => {
    expect(await repository.loadTestSmells()).toEqual([]);
    expect(await repository.loadTestSmellsEntries()).toEqual([]);
  });

  it('loads the latest persisted analysis', async () => {
    await store.save({
      entries: [
        {
          fetchedAt: '2026-01-01T00:00:00.000Z',
          data: [buildFileAnalysis({ filePath: 'old.ts' })],
        },
        {
          fetchedAt: '2026-01-02T00:00:00.000Z',
          data: [buildFileAnalysis({ filePath: 'new.ts' })],
        },
      ],
    });

    const analyses = await repository.loadTestSmells();

    expect(analyses.map((analysis) => analysis.filePath)).toEqual(['new.ts']);
  });

  it('filters by language and framework', async () => {
    await store.save({
      entries: [
        {
          fetchedAt: '2026-01-01T00:00:00.000Z',
          data: [
            buildFileAnalysis({
              filePath: 'app.spec.ts',
              language: 'typescript',
              framework: 'jest',
            }),
            buildFileAnalysis({ filePath: 'AppTest.java', language: 'java', framework: 'junit' }),
          ],
        },
      ],
    });

    const analyses = await repository.loadTestSmells({ language: 'java', framework: 'junit' });

    expect(analyses.map((analysis) => analysis.filePath)).toEqual(['AppTest.java']);
  });

  it('returns every persisted entry', async () => {
    await store.save({
      entries: [
        { fetchedAt: '2026-01-01T00:00:00.000Z', data: [] },
        { fetchedAt: '2026-01-02T00:00:00.000Z', data: [] },
      ],
    });

    const entries = await repository.loadTestSmellsEntries();

    expect(entries.map((entry) => entry.fetchedAt)).toEqual([
      '2026-01-01T00:00:00.000Z',
      '2026-01-02T00:00:00.000Z',
    ]);
  });
});
