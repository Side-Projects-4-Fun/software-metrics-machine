import { changeRequestAPI } from '@/server/api/changeRequest';
import { fetchAPI } from '@/server/api/client';
import { TestFileReviewCommentsBuilder } from '../../builders/api-response/test-file-review-comments.builder';

jest.mock('@/server/api/client', () => ({
  fetchAPI: jest.fn(),
}));

const mockFetchAPI = fetchAPI as jest.Mock;

describe('changeRequestAPI.detectTestFileReviewComments', () => {
  beforeEach(() => {
    mockFetchAPI.mockReset();
  });

  it('calls the detect endpoint with the test-file-review-comments detector and filters', async () => {
    mockFetchAPI.mockResolvedValue(new TestFileReviewCommentsBuilder().build());

    await changeRequestAPI.detectTestFileReviewComments({
      start_date: '2026-01-01',
      end_date: '2026-01-31',
      status: 'merged',
    });

    expect(mockFetchAPI).toHaveBeenCalledWith('/change-requests/detect', {
      start_date: '2026-01-01',
      end_date: '2026-01-31',
      status: 'merged',
      detector: 'test-file-review-comments',
    });
  });

  it('returns the detector report unchanged', async () => {
    const report = new TestFileReviewCommentsBuilder().build();
    mockFetchAPI.mockResolvedValue(report);

    const result = await changeRequestAPI.detectTestFileReviewComments();

    expect(result).toBe(report);
  });
});
