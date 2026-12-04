import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = {
  detectBddStyle: vi.fn(async () => ({ detectorId: 'issue-bdd-style' })),
};

vi.mock('../src/metrics-reader', () => ({
  McpMetricsReader: vi.fn(),
  createMcpMetricsReader: vi.fn(() => mocks),
}));

const { findTool } = await import('../src/tools');

describe('smm_detect_issues wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwards issue detector filters to the reader', async () => {
    const tool = findTool('smm_detect_issues');
    expect(tool).toBeDefined();

    await tool!.handler({
      project: 'owner/repo',
      detector: 'bdd-style',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'open',
      labels: 'bug,frontend',
    });

    expect(mocks.detectBddStyle).toHaveBeenCalledTimes(1);
    expect(mocks.detectBddStyle).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'open',
      labels: 'bug,frontend',
    });
  });
});
