import { sourceCodeAPI } from '@/server/api/sourceCode';
import { fetchAPI } from '@/server/api/client';
import { TestFileRatioBuilder } from '../../builders/api-response/test-file-ratio.builder';

jest.mock('@/server/api/client', () => ({
  fetchAPI: jest.fn(),
}));

const mockFetchAPI = fetchAPI as jest.Mock;

describe('sourceCodeAPI.oneToOneTestFiles', () => {
  beforeEach(() => {
    mockFetchAPI.mockReset();
  });

  it('calls the detect endpoint with the one-to-one-test-files detector and filters', async () => {
    mockFetchAPI.mockResolvedValue(new TestFileRatioBuilder().build());

    await sourceCodeAPI.oneToOneTestFiles({
      include_only: 'src/**',
      ignore_files: '**/legacy/**',
    });

    expect(mockFetchAPI).toHaveBeenCalledWith('/code/detect', {
      include_only: 'src/**',
      ignore_files: '**/legacy/**',
      detector: 'one-to-one-test-files',
    });
  });

  it('returns the detector report unchanged', async () => {
    const report = new TestFileRatioBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    const result = await sourceCodeAPI.oneToOneTestFiles();

    expect(result).toBe(report);
  });
});
