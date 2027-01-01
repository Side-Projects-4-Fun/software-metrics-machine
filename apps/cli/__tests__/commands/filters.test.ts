import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command } from 'commander';
import { defaultFilters, type SavedFilterEntry } from '@smmachine/core';
import { commands } from '../../src';

const mocks = vi.hoisted(() => ({
  listFilters: vi.fn(),
  saveFilter: vi.fn(),
  showFilter: vi.fn(),
  deleteFilter: vi.fn(),
}));

vi.mock('../../src/commands/helpers/filter-helper', () => mocks);

const savedFilter: SavedFilterEntry = {
  id: 'f1',
  name: 'ci-filter',
  section: 'pipelines',
  repository: 'acme/widgets',
  createdAt: '2026-01-01T00:00:00.000Z',
  filters: {
    ...defaultFilters,
    startDate: '2026-01-01',
    endDate: '2026-01-31',
    workflowSelector: 'ci',
    jobSelector: ['build', 'test'],
  },
};

describe('cli: Filters Commands', () => {
  let program: Command;
  let consoleSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;

  const getOutput = () =>
    consoleSpy.mock.calls
      .flat()
      .filter((value: unknown): value is string => typeof value === 'string')
      .join('\n');

  beforeEach(() => {
    vi.stubEnv('SMM_STORE_DATA_AT', '/tmp');
    vi.stubEnv('OWNER_REPO_GIT_PROVIDER', 'github');
    vi.stubEnv('OWNER_REPO_GITHUB_TOKEN', 'fake-token');
    vi.stubEnv('OWNER_REPO_GIT_REPOSITORY_PATH', '/tmp/repo');

    mocks.showFilter.mockResolvedValue(savedFilter);
    consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    exitSpy = vi.spyOn(process, 'exit').mockImplementation((code?: number) => {
      throw new Error(`process.exit(${code ?? 0})`);
    });
    program = commands();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    exitSpy.mockRestore();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('filters show', () => {
    it('prints the saved filter details', async () => {
      await program.parseAsync(['filters', 'show', 'ci-filter'], { from: 'user' });

      const output = getOutput();
      expect(mocks.showFilter).toHaveBeenCalledWith(expect.anything(), 'ci-filter');
      expect(output).toContain('Filter: ci-filter');
      expect(output).toContain('Section: pipelines');
      expect(output).toContain('Repository: acme/widgets');
      expect(output).toContain('ID: f1');
      expect(output).toContain('startDate: 2026-01-01');
      expect(output).toContain('endDate: 2026-01-31');
      expect(output).toContain('workflowSelector: ci');
      expect(output).toContain('jobSelector: build, test');
      expect(output).toContain('timezone: (none)');
    });

    it('prints the saved filter as JSON when requested', async () => {
      await program.parseAsync(['filters', 'show', 'ci-filter', '--output', 'json'], {
        from: 'user',
      });

      const output = getOutput();
      expect(output).toContain('"id": "f1"');
      expect(output).toContain('"name": "ci-filter"');
      expect(output).toContain('"section": "pipelines"');
    });

    it('reports when the saved filter does not exist', async () => {
      mocks.showFilter.mockResolvedValue(null);

      await program.parseAsync(['filters', 'show', 'missing-filter'], { from: 'user' });

      expect(getOutput()).toContain('Filter "missing-filter" not found.');
    });
  });
});
