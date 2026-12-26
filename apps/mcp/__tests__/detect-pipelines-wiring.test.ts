import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = {
  detectFlakyTests: vi.fn(async () => ({ detectorId: 'pl-flaky-tests' })),
  detectTestFailureRate: vi.fn(async () => ({ detectorId: 'pl-test-failure-rate' })),
  detectTestSuiteDuration: vi.fn(async () => ({ detectorId: 'pl-test-suite-duration' })),
  detectTestSuiteContinuity: vi.fn(async () => ({ detectorId: 'pl-test-suite-continuity' })),
  detectIntegrationTestExecutions: vi.fn(async () => ({
    detectorId: 'pl-integration-test-executions',
  })),
};

vi.mock('../src/metrics-reader', () => ({
  McpMetricsReader: vi.fn(),
  createMcpMetricsReader: vi.fn(() => mocks),
}));

const { findTool } = await import('../src/tools');

describe('smm_detect_pipelines wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwards detector filters to the reader', async () => {
    const tool = findTool('smm_detect_pipelines');
    expect(tool).toBeDefined();

    await tool!.handler({
      project: 'owner/repo',
      detector: 'flaky-tests',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      event: 'push,pull_request',
      minRuns: 3,
    });

    expect(mocks.detectFlakyTests).toHaveBeenCalledTimes(1);
    expect(mocks.detectFlakyTests).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      event: 'push,pull_request',
      minRuns: 3,
    });
  });

  it('passes undefined filters when omitted', async () => {
    const tool = findTool('smm_detect_pipelines');

    await tool!.handler({ project: 'owner/repo' });

    expect(mocks.detectFlakyTests).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      event: undefined,
      minRuns: undefined,
    });
  });

  it('dispatches test-failure-rate to the failure-rate reader', async () => {
    const tool = findTool('smm_detect_pipelines');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'test-failure-rate',
      minRuns: 2,
      minFailureRate: 0.5,
    });

    expect(mocks.detectTestFailureRate).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      event: undefined,
      minRuns: 2,
      minFailureRate: 0.5,
    });
    expect(mocks.detectFlakyTests).not.toHaveBeenCalled();
  });

  it('dispatches test-suite-duration to the duration reader', async () => {
    const tool = findTool('smm_detect_pipelines');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'test-suite-duration',
      event: 'push',
      minRuns: 2,
    });

    expect(mocks.detectTestSuiteDuration).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      event: 'push',
      minRuns: 2,
    });
    expect(mocks.detectFlakyTests).not.toHaveBeenCalled();
  });

  it('dispatches test-suite-continuity to the continuity reader', async () => {
    const tool = findTool('smm_detect_pipelines');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'test-suite-continuity',
      event: 'pull_request',
      minCoverage: 0.8,
    });

    expect(mocks.detectTestSuiteContinuity).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      event: 'pull_request',
      minCoverage: 0.8,
    });
    expect(mocks.detectFlakyTests).not.toHaveBeenCalled();
  });

  it('accepts the canonical pl-test-suite-continuity id', async () => {
    const tool = findTool('smm_detect_pipelines');

    await tool!.handler({ detector: 'pl-test-suite-continuity' });

    expect(mocks.detectTestSuiteContinuity).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      event: undefined,
      minCoverage: undefined,
    });
  });

  it('dispatches integration-test-executions to the integration executions reader', async () => {
    const tool = findTool('smm_detect_pipelines');

    await tool!.handler({
      project: 'owner/repo',
      detector: 'integration-test-executions',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      event: 'push',
    });

    expect(mocks.detectIntegrationTestExecutions).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      event: 'push',
    });
    expect(mocks.detectFlakyTests).not.toHaveBeenCalled();
  });

  it('accepts the canonical pl-integration-test-executions id', async () => {
    const tool = findTool('smm_detect_pipelines');

    await tool!.handler({ detector: 'pl-integration-test-executions' });

    expect(mocks.detectIntegrationTestExecutions).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      event: undefined,
    });
  });
});
