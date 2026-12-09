import axios from 'axios';
import type { Logger } from '@smmachine/utils';
import type { TestSmellProvider, TestSmellProviderId } from '../test-smells/test-smells-client';
import type {
  TestSmellDetectFileInput,
  TestSmellFileResult,
  TestSmellOccurrence,
  TestSmellTarget,
  TestSmellTestAnalysis,
} from '../test-smells/types';
import { DEFAULT_TEST_SMELL_FRAMEWORKS, TEST_SMELL_LANGUAGES } from '../test-smells/types';
import type { AromaDrApiTestSuite, AromaDrFileResponse } from './aromadr-response-types';

export interface AromaDrHttpResponse<Payload> {
  data: Payload;
}

export interface AromaDrHttpClient {
  post<Payload>(url: string, body: unknown): Promise<AromaDrHttpResponse<Payload>>;
}

export interface AromaDrAxiosOptions {
  baseURL: string;
  timeout: number;
}

export type AromaDrHttpClientFactory = (options: AromaDrAxiosOptions) => AromaDrHttpClient;

export const createAromaDrHttpClient: AromaDrHttpClientFactory = (options) => {
  const instance = axios.create(options);

  return {
    post: <Payload>(url: string, body: unknown) => instance.post<Payload>(url, body),
  };
};

const DEFAULT_AROMADR_URL = 'http://localhost:3000';
const DEFAULT_TIMEOUT_MS = 60000;

function aromaDrTargets(): TestSmellTarget[] {
  return TEST_SMELL_LANGUAGES.map((language) => ({
    language,
    framework: DEFAULT_TEST_SMELL_FRAMEWORKS[language],
  }));
}

export class AromaDrTestSmellProvider implements TestSmellProvider {
  readonly provider: TestSmellProviderId = 'aromadr';
  readonly targets: readonly TestSmellTarget[] = aromaDrTargets();

  private readonly httpClient: AromaDrHttpClient;
  private readonly baseUrl: string;

  constructor(
    url: string,
    private readonly logger: Logger,
    createHttpClient: AromaDrHttpClientFactory = createAromaDrHttpClient
  ) {
    this.baseUrl = (url || DEFAULT_AROMADR_URL).replace(/\/+$/, '');
    this.httpClient = createHttpClient({
      baseURL: this.baseUrl,
      timeout: DEFAULT_TIMEOUT_MS,
    });
  }

  async detectFileTestSmells(input: TestSmellDetectFileInput): Promise<TestSmellFileResult> {
    try {
      this.logger.info(
        `Detecting test smells with AromaDr (${this.baseUrl}) for ${input.language}/${input.framework}`
      );

      const response = await this.httpClient.post<AromaDrFileResponse>(
        '/file-test-smells/detect',
        input
      );

      const testSuites = Array.isArray(response.data.testSuites) ? response.data.testSuites : [];

      return { tests: testSuites.flatMap((suite) => this.toTests(suite)) };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to detect test smells with AromaDr: ${message}`);

      if (axios.isAxiosError(error)) {
        if (error.response?.status === 422) {
          const detail =
            typeof error.response.data?.message === 'string'
              ? error.response.data.message
              : message;
          throw new Error(`AromaDr rejected the test file: ${detail}`);
        }

        if (error.response?.status === 404) {
          throw new Error(
            `AromaDr endpoint not found at ${this.baseUrl}. Check the AROMADR_URL configuration.`
          );
        }

        if (error.code === 'ECONNREFUSED') {
          throw new Error(
            `AromaDr is not reachable at ${this.baseUrl}. Start it with: docker run --rm -p 3000:3000 publioblenilio/aromadr`
          );
        }

        if (error.code === 'ECONNABORTED') {
          throw new Error('AromaDr request timed out (60s).');
        }
      }

      throw error;
    }
  }

  private toTests(suite: AromaDrApiTestSuite): TestSmellTestAnalysis[] {
    const tests = Array.isArray(suite.tests) ? suite.tests : [];

    return tests.map((entry) => {
      const smells = Array.isArray(entry.testSmells) ? entry.testSmells : [];

      return {
        name: entry.test?.name ?? 'unknown',
        suiteName: suite.testSuite?.name ?? 'suite',
        startLine: entry.test?.startLine ?? 0,
        endLine: entry.test?.endLine ?? 0,
        smells: smells.flatMap((smell): TestSmellOccurrence[] => {
          if (typeof smell.name !== 'string') {
            return [];
          }

          return [
            {
              name: smell.name,
              startLine: smell.startLine ?? 0,
              startColumn: smell.startColumn ?? 0,
              endLine: smell.endLine ?? 0,
              endColumn: smell.endColumn ?? 0,
            },
          ];
        }),
      };
    });
  }
}
