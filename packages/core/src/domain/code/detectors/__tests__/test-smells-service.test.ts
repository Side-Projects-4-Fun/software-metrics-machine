import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InMemoryRepository } from '../../../../test/repositories/in-memory-repository';
import type {
  TestSmellFileAnalysis,
  TestSmellTimestampedStore,
} from '../../../../providers/test-smells/types';
import { TestSmellRepository } from '../../../../providers/test-smells/repositories/test-smells-repository';
import type { ITestSmellFetchRepository } from '../../../../providers/test-smells/repositories/test-smells-fetch-repository';
import { TestSmellsService } from '../test-smells-service';
import {
  buildFileAnalysis,
  buildSmell,
  buildTestAnalysis,
} from '../../../../providers/test-smells/__tests__/test-smells-test-data';

const cachedFiles: TestSmellFileAnalysis[] = [
  buildFileAnalysis({
    filePath: 'src/cached.spec.ts',
    tests: [buildTestAnalysis({ smells: [buildSmell('IgnoredTest')] })],
  }),
];

const fetchedFiles: TestSmellFileAnalysis[] = [
  buildFileAnalysis({
    filePath: 'src/fetched.spec.ts',
    tests: [buildTestAnalysis({ smells: [buildSmell('EmptyTest')] })],
  }),
];

describe('TestSmellsService', () => {
  let store: InMemoryRepository<TestSmellTimestampedStore<TestSmellFileAnalysis[]>>;
  let readRepository: TestSmellRepository;
  let fetchRepository: ITestSmellFetchRepository;
  let service: TestSmellsService;

  beforeEach(() => {
    store = new InMemoryRepository<TestSmellTimestampedStore<TestSmellFileAnalysis[]>>();
    readRepository = new TestSmellRepository(store);
    fetchRepository = {
      fetchTestSmells: vi.fn().mockResolvedValue(fetchedFiles),
    };
    service = new TestSmellsService(fetchRepository, readRepository);
  });

  it('uses the persisted analysis when a cache exists', async () => {
    await store.save({
      entries: [{ fetchedAt: '2026-01-01T00:00:00.000Z', data: cachedFiles }],
    });

    const report = await service.detectTestSmells();

    expect(fetchRepository.fetchTestSmells).not.toHaveBeenCalled();
    expect(report.summary?.smellCount).toBe(1);
    expect(report.matched[0].item.filePath).toBe('src/cached.spec.ts');
  });

  it('fetches when the cache is empty', async () => {
    const report = await service.detectTestSmells({ language: 'typescript' });

    expect(fetchRepository.fetchTestSmells).toHaveBeenCalledWith({ language: 'typescript' });
    expect(report.matched[0].item.filePath).toBe('src/fetched.spec.ts');
  });

  it('refreshes even when a cache exists', async () => {
    await store.save({
      entries: [{ fetchedAt: '2026-01-01T00:00:00.000Z', data: cachedFiles }],
    });

    const report = await service.detectTestSmells({ refresh: true });

    expect(fetchRepository.fetchTestSmells).toHaveBeenCalledTimes(1);
    expect(report.matched[0].item.filePath).toBe('src/fetched.spec.ts');
  });

  it('reads without fetching for the read-only path', async () => {
    await store.save({
      entries: [{ fetchedAt: '2026-01-01T00:00:00.000Z', data: [...cachedFiles, ...fetchedFiles] }],
    });

    const report = await service.getTestSmells();

    expect(fetchRepository.fetchTestSmells).not.toHaveBeenCalled();
    expect(report.summary?.smellCount).toBe(2);
  });

  it('filters the read-only report by language and framework', async () => {
    await store.save({
      entries: [
        {
          fetchedAt: '2026-01-01T00:00:00.000Z',
          data: [
            ...cachedFiles,
            buildFileAnalysis({
              filePath: 'src/JavaTest.java',
              language: 'java',
              framework: 'junit',
              tests: [buildTestAnalysis({ smells: [buildSmell('SleepyTest')] })],
            }),
          ],
        },
      ],
    });

    const report = await service.getTestSmells({ language: 'java', framework: 'junit' });

    expect(report.summary?.smellCount).toBe(1);
    expect(report.matched[0].item.filePath).toBe('src/JavaTest.java');
  });
});
