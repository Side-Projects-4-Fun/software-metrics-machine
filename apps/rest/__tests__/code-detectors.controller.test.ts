import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  buildDetectionReport,
  OneToOneTestFilesService,
  TestSmellsService,
  type AnalyzedTest,
  type ProductionFileTestMapping,
} from '@smmachine/core';
import { CodeDetectorsController } from '../src/controllers/code-detectors.controller';

const report = buildDetectionReport<AnalyzedTest>({
  detectorId: 'code-test-smells',
  namespace: 'code',
  total: 1,
  matched: [
    {
      item: {
        filePath: 'src/app.spec.ts',
        language: 'typescript',
        framework: 'jest',
        suiteName: 'App',
        testName: 'works',
        startLine: 1,
        endLine: 4,
        smells: [
          {
            name: 'AssertionRoulette',
            startLine: 2,
            startColumn: 3,
            endLine: 2,
            endColumn: 20,
          },
        ],
      },
      evidence: { description: 'works has AssertionRoulette' },
    },
  ],
  unmatched: [],
  summary: {
    filesAnalyzed: 1,
    failedFiles: 0,
    testsAnalyzed: 1,
    testsWithSmells: 1,
    smellCount: 1,
    smellsPerTest: 1,
    smellCounts: { AssertionRoulette: 1 },
    topSmell: 'AssertionRoulette',
  },
});

const ratioReport = buildDetectionReport<ProductionFileTestMapping>({
  detectorId: 'code-one-to-one-test-files',
  namespace: 'code',
  total: 2,
  matched: [
    {
      item: {
        productionFile: 'src/cart.ts',
        testFiles: ['src/cart.test.ts'],
        testFileCount: 1,
        isOneToOne: true,
      },
      evidence: {
        description: 'src/cart.ts is tested by exactly one test file: src/cart.test.ts',
      },
    },
  ],
  unmatched: [
    {
      productionFile: 'src/pricing.ts',
      testFiles: [],
      testFileCount: 0,
      isOneToOne: false,
    },
  ],
  summary: {
    totalProductionFiles: 2,
    totalTestFiles: 1,
    oneToOnePairs: 1,
    oneToOnePercent: 50,
    productionFilesWithoutTests: 1,
    productionFilesWithMultipleTests: 0,
    orphanTestFileCount: 0,
    orphanTestFiles: [],
    testFilesPerProductionFile: 0.5,
  },
});

function createController(): {
  controller: CodeDetectorsController;
  getTestSmells: ReturnType<typeof vi.fn>;
  detectOneToOneTestFiles: ReturnType<typeof vi.fn>;
} {
  const getTestSmells = vi.fn().mockResolvedValue(report);
  const detectOneToOneTestFiles = vi.fn().mockResolvedValue(ratioReport);
  const testSmellsService = Object.create(TestSmellsService.prototype) as TestSmellsService;
  testSmellsService.getTestSmells = getTestSmells;
  const ratioService = Object.create(
    OneToOneTestFilesService.prototype
  ) as OneToOneTestFilesService;
  ratioService.detectOneToOneTestFiles = detectOneToOneTestFiles;

  return {
    controller: new CodeDetectorsController(testSmellsService, ratioService),
    getTestSmells,
    detectOneToOneTestFiles,
  };
}

describe('CodeDetectorsController', () => {
  it('runs the test-smells detector by default', async () => {
    const { controller, getTestSmells } = createController();

    const result = await controller.detect();

    expect(getTestSmells).toHaveBeenCalledWith({
      language: undefined,
      framework: undefined,
    });
    expect(result.detectorId).toBe('code-test-smells');
  });

  it('normalizes language and framework filters', async () => {
    const { controller, getTestSmells } = createController();

    await controller.detect('test-smells', 'TypeScript', 'Jest');

    expect(getTestSmells).toHaveBeenCalledWith({
      language: 'typescript',
      framework: 'jest',
    });
  });

  it('rejects an unknown detector', async () => {
    const { controller } = createController();

    await expect(controller.detect('unknown')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an unsupported language', async () => {
    const { controller } = createController();

    await expect(controller.detect('test-smells', 'ruby')).rejects.toBeInstanceOf(
      BadRequestException
    );
  });

  it('rejects an unsupported framework', async () => {
    const { controller } = createController();

    await expect(controller.detect('test-smells', undefined, 'mocha')).rejects.toBeInstanceOf(
      BadRequestException
    );
  });

  it('runs the one-to-one test files detector and forwards pattern filters', async () => {
    const { controller, detectOneToOneTestFiles } = createController();

    const result = await controller.detect(
      'one-to-one-test-files',
      undefined,
      undefined,
      'src/**',
      '**/legacy/**'
    );

    expect(detectOneToOneTestFiles).toHaveBeenCalledWith({
      includePatterns: 'src/**',
      ignorePatterns: '**/legacy/**',
    });
    expect(result.detectorId).toBe('code-one-to-one-test-files');
  });

  it('accepts the code-one-to-one-test-files catalog id', async () => {
    const { controller, detectOneToOneTestFiles } = createController();

    await controller.detect('code-one-to-one-test-files');

    expect(detectOneToOneTestFiles).toHaveBeenCalledTimes(1);
  });
});
