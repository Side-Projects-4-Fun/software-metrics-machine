import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = {
  detectTestFileReviewComments: vi.fn(async () => ({
    detectorId: 'cr-test-file-review-comments',
  })),
};

vi.mock('../src/metrics-reader', () => ({
  McpMetricsReader: vi.fn(),
  createMcpMetricsReader: vi.fn(() => mocks),
}));

const { findTool } = await import('../src/tools');

describe('smm_detect_change_requests wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('defaults to the test-file-review-comments detector and forwards filters', async () => {
    const tool = findTool('smm_detect_change_requests');
    expect(tool).toBeDefined();

    await tool!.handler({
      project: 'owner/repo',
      timezone: 'Europe/Madrid',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'merged',
      labels: 'feature',
    });

    expect(mocks.detectTestFileReviewComments).toHaveBeenCalledTimes(1);
    const forwarded = mocks.detectTestFileReviewComments.mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(forwarded.project).toBe('owner/repo');
    expect(forwarded.timezone).toBe('Europe/Madrid');
    expect(forwarded.startDate).toBe('2026-01-01');
    expect(forwarded.endDate).toBe('2026-01-31');
    expect(forwarded.status).toBe('merged');
    expect(forwarded.labels).toBe('feature');
  });

  it('accepts the alias and canonical catalog id', async () => {
    const tool = findTool('smm_detect_change_requests');

    await tool!.handler({ detector: 'test-file-review-comments' });
    await tool!.handler({ detector: 'cr-test-file-review-comments' });

    expect(mocks.detectTestFileReviewComments).toHaveBeenCalledTimes(2);
  });

  it('rejects an unknown detector', async () => {
    const tool = findTool('smm_detect_change_requests');

    await expect(tool!.handler({ detector: 'unknown' })).rejects.toThrow(
      'Unknown detector "unknown". Supported: test-file-review-comments.'
    );
  });

  it('rejects a detector from another namespace', async () => {
    const tool = findTool('smm_detect_change_requests');

    await expect(tool!.handler({ detector: 'flaky-tests' })).rejects.toThrow(
      'Detector "flaky-tests" is not a change request detector. Supported: test-file-review-comments.'
    );
  });
});
