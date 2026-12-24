import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = {
  getTestSmells: vi.fn(async () => ({ detectorId: 'code-test-smells' })),
  detectOneToOneTestFiles: vi.fn(async () => ({ detectorId: 'code-one-to-one-test-files' })),
};

vi.mock('../src/metrics-reader', () => ({
  McpMetricsReader: vi.fn(),
  createMcpMetricsReader: vi.fn(() => mocks),
}));

const { findTool } = await import('../src/tools');

describe('smm_detect_code wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwards language and framework filters to the reader', async () => {
    const tool = findTool('smm_detect_code');
    expect(tool).toBeDefined();

    await tool!.handler({
      project: 'owner/repo',
      detector: 'test-smells',
      language: 'typescript',
      framework: 'jest',
    });

    expect(mocks.getTestSmells).toHaveBeenCalledTimes(1);
    expect(mocks.getTestSmells).toHaveBeenCalledWith({
      language: 'typescript',
      framework: 'jest',
    });
  });

  it('defaults to the test-smells detector', async () => {
    const tool = findTool('smm_detect_code');

    await tool!.handler({ project: 'owner/repo' });

    expect(mocks.getTestSmells).toHaveBeenCalledWith({
      language: undefined,
      framework: undefined,
    });
  });

  it('rejects an unknown detector', async () => {
    const tool = findTool('smm_detect_code');

    await expect(tool!.handler({ detector: 'unknown' })).rejects.toThrow(
      'Unknown detector "unknown". Supported: test-smells, one-to-one-test-files.'
    );
  });

  it('rejects a detector from another namespace', async () => {
    const tool = findTool('smm_detect_code');

    await expect(tool!.handler({ detector: 'flaky-tests' })).rejects.toThrow(
      'Detector "flaky-tests" is not a code detector. Supported: test-smells, one-to-one-test-files.'
    );
  });

  it('dispatches one-to-one-test-files with pattern filters', async () => {
    const tool = findTool('smm_detect_code');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'one-to-one-test-files',
      includePatterns: 'src/**',
      ignorePatterns: '**/legacy/**',
    });

    expect(mocks.detectOneToOneTestFiles).toHaveBeenCalledWith({
      includePatterns: 'src/**',
      ignorePatterns: '**/legacy/**',
    });
    expect(mocks.getTestSmells).not.toHaveBeenCalled();
  });

  it('accepts the canonical code-one-to-one-test-files id', async () => {
    const tool = findTool('smm_detect_code');

    await tool!.handler({ detector: 'code-one-to-one-test-files' });

    expect(mocks.detectOneToOneTestFiles).toHaveBeenCalledWith({
      includePatterns: undefined,
      ignorePatterns: undefined,
    });
  });
});
