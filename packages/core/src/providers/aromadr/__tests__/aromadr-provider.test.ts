import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { AromaDrTestSmellProvider } from '../aromadr-provider';
import { MockLoggerBuilder } from '../../../test/infrastructure/mock-logger-builder';

const AROMADR_URL = 'http://aromadr.example.com';
const DETECT_URL = `${AROMADR_URL}/file-test-smells/detect`;
const logger = new MockLoggerBuilder().build();

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

function createProvider(): AromaDrTestSmellProvider {
  return new AromaDrTestSmellProvider(AROMADR_URL, logger);
}

describe('AromaDrTestSmellProvider', () => {
  it('declares itself as the aromadr provider with its supported targets', () => {
    const provider = createProvider();

    expect(provider.provider).toBe('aromadr');
    expect(provider.targets).toEqual([
      { language: 'csharp', framework: 'xunit' },
      { language: 'java', framework: 'junit' },
      { language: 'javascript', framework: 'jest' },
      { language: 'typescript', framework: 'jest' },
      { language: 'python', framework: 'pytest' },
    ]);
  });

  it('posts the file content and normalizes the response', async () => {
    let receivedBody: unknown;

    server.use(
      http.post(DETECT_URL, async ({ request }) => {
        receivedBody = await request.json();
        return HttpResponse.json({
          testSuites: [
            {
              testSuite: { name: 'App', isExclusive: false, isIgnored: false },
              tests: [
                {
                  test: {
                    name: 'works',
                    isExclusive: false,
                    isIgnored: false,
                    startLine: 3,
                    startColumn: 1,
                    endLine: 9,
                    endColumn: 2,
                  },
                  testSmells: [
                    {
                      name: 'AssertionRoulette',
                      startLine: 5,
                      startColumn: 3,
                      endLine: 5,
                      endColumn: 30,
                    },
                  ],
                },
              ],
            },
          ],
        });
      })
    );

    const result = await createProvider().detectFileTestSmells({
      language: 'typescript',
      framework: 'jest',
      testFileContent: 'it("works", () => { expect(1).toBe(1); });',
    });

    expect(receivedBody).toEqual({
      language: 'typescript',
      framework: 'jest',
      testFileContent: 'it("works", () => { expect(1).toBe(1); });',
    });
    expect(result.tests).toEqual([
      {
        name: 'works',
        suiteName: 'App',
        startLine: 3,
        endLine: 9,
        smells: [
          {
            name: 'AssertionRoulette',
            startLine: 5,
            startColumn: 3,
            endLine: 5,
            endColumn: 30,
          },
        ],
      },
    ]);
  });

  it('returns no tests when the response omits testSuites', async () => {
    server.use(http.post(DETECT_URL, () => HttpResponse.json({ testFileAST: {} })));

    const result = await createProvider().detectFileTestSmells({
      language: 'java',
      framework: 'junit',
      testFileContent: 'class AppTest {}',
    });

    expect(result.tests).toEqual([]);
  });

  it('surfaces the AromaDr validation message on 422', async () => {
    server.use(
      http.post(DETECT_URL, () =>
        HttpResponse.json({ message: 'language or framework is not supported' }, { status: 422 })
      )
    );

    await expect(
      createProvider().detectFileTestSmells({
        language: 'python',
        framework: 'pytest',
        testFileContent: 'def test_app(): pass',
      })
    ).rejects.toThrow('AromaDr rejected the test file: language or framework is not supported');
  });

  it('reports a missing endpoint on 404', async () => {
    server.use(http.post(DETECT_URL, () => new HttpResponse(null, { status: 404 })));

    await expect(
      createProvider().detectFileTestSmells({
        language: 'csharp',
        framework: 'xunit',
        testFileContent: 'class AppTests {}',
      })
    ).rejects.toThrow(`AromaDr endpoint not found at ${AROMADR_URL}`);
  });
});
