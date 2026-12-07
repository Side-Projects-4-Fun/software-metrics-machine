import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = {
  getTestSmells: vi.fn(async () => ({ detectorId: 'code-test-smells' })),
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
      'Unknown detector "unknown". Supported: test-smells.'
    );
  });

  it('rejects a detector from another namespace', async () => {
    const tool = findTool('smm_detect_code');

    await expect(tool!.handler({ detector: 'flaky-tests' })).rejects.toThrow(
      'Detector "flaky-tests" is not a code detector. Supported: test-smells.'
    );
  });
});
