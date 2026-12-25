import { pipelineAPI } from '@/server/api/pipeline';
import { fetchAPI } from '@/server/api/client';

jest.mock('@/server/api/client', () => ({
  fetchAPI: jest.fn(),
}));

const mockFetchAPI = fetchAPI as jest.Mock;

describe('pipelineAPI.detectFlakyTests', () => {
  beforeEach(() => {
    mockFetchAPI.mockReset();
  });

  it('calls the detect endpoint with the flaky-tests detector and filters', async () => {
    mockFetchAPI.mockResolvedValue({ total: 0 });

    await pipelineAPI.detectFlakyTests({ start_date: '2026-01-01', min_runs: 2 });

    expect(mockFetchAPI).toHaveBeenCalledWith('/pipelines/detect', {
      detector: 'flaky-tests',
      start_date: '2026-01-01',
      min_runs: 2,
    });
  });

  it('returns the detector report unchanged', async () => {
    const report = { detectorId: 'pl-flaky-tests', total: 1, matchedCount: 1 };
    mockFetchAPI.mockResolvedValue(report);

    const result = await pipelineAPI.detectFlakyTests();

    expect(result).toBe(report);
  });

  it('calls the detect endpoint with the test-failure-rate detector', async () => {
    mockFetchAPI.mockResolvedValue({ total: 0 });

    await pipelineAPI.detectTestFailureRate({ min_failure_rate: 0.5 });

    expect(mockFetchAPI).toHaveBeenCalledWith('/pipelines/detect', {
      detector: 'test-failure-rate',
      min_failure_rate: 0.5,
    });
  });

  it('calls the detect endpoint with the test-suite-duration detector', async () => {
    mockFetchAPI.mockResolvedValue({ total: 0 });

    await pipelineAPI.detectTestSuiteDuration({ min_runs: 1 });

    expect(mockFetchAPI).toHaveBeenCalledWith('/pipelines/detect', {
      detector: 'test-suite-duration',
      min_runs: 1,
    });
  });

  it('calls the detect endpoint with the test-suite-continuity detector', async () => {
    mockFetchAPI.mockResolvedValue({ total: 0 });

    await pipelineAPI.detectTestSuiteContinuity({ min_coverage: 0.5, event: 'push' });

    expect(mockFetchAPI).toHaveBeenCalledWith('/pipelines/detect', {
      detector: 'test-suite-continuity',
      min_coverage: 0.5,
      event: 'push',
    });
  });
});
