import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = {
  detectBddStyle: vi.fn(async () => ({ detectorId: 'issue-bdd-style' })),
  detectAuthorProportion: vi.fn(async () => ({ detectorId: 'issue-author-proportion' })),
  detectBugRatio: vi.fn(async () => ({ detectorId: 'issue-bug-ratio' })),
  detectScopeUpdates: vi.fn(async () => ({ detectorId: 'issue-scope-updates' })),
  detectSpikeProportion: vi.fn(async () => ({ detectorId: 'issue-spike-proportion' })),
  detectCommitTicketLinkage: vi.fn(async () => ({
    detectorId: 'issue-commit-ticket-linkage',
  })),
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

  it('dispatches author-proportion to the author-proportion reader', async () => {
    const tool = findTool('smm_detect_issues');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'author-proportion',
      status: 'open',
    });

    expect(mocks.detectAuthorProportion).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      status: 'open',
      labels: undefined,
    });
    expect(mocks.detectBddStyle).not.toHaveBeenCalled();
  });

  it('dispatches spike-proportion to the spike-proportion reader', async () => {
    const tool = findTool('smm_detect_issues');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'spike-proportion',
      status: 'open',
    });

    expect(mocks.detectSpikeProportion).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      status: 'open',
      labels: undefined,
    });
    expect(mocks.detectBddStyle).not.toHaveBeenCalled();
  });

  it('dispatches bug-ratio to the bug-ratio reader', async () => {
    const tool = findTool('smm_detect_issues');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'bug-ratio',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'open',
      labels: 'bug',
    });

    expect(mocks.detectBugRatio).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'open',
      labels: 'bug',
    });
    expect(mocks.detectBddStyle).not.toHaveBeenCalled();
    expect(mocks.detectSpikeProportion).not.toHaveBeenCalled();
  });

  it('dispatches scope-updates to the scope-updates reader', async () => {
    const tool = findTool('smm_detect_issues');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'scope-updates',
      status: 'open',
    });

    expect(mocks.detectScopeUpdates).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      status: 'open',
      labels: undefined,
    });
    expect(mocks.detectBddStyle).not.toHaveBeenCalled();
    expect(mocks.detectBugRatio).not.toHaveBeenCalled();
  });

  it('dispatches commit-ticket-linkage to the commit ticket linkage reader', async () => {
    const tool = findTool('smm_detect_issues');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'commit-ticket-linkage',
    });

    expect(mocks.detectCommitTicketLinkage).toHaveBeenCalledTimes(1);
    expect(mocks.detectBddStyle).not.toHaveBeenCalled();
    expect(mocks.detectAuthorProportion).not.toHaveBeenCalled();
  });
});
