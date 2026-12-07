import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { buildDetectionReport, TestSmellsService, type AnalyzedTest } from '@smmachine/core';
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

function createController(): {
  controller: CodeDetectorsController;
  getTestSmells: ReturnType<typeof vi.fn>;
} {
  const getTestSmells = vi.fn().mockResolvedValue(report);
  const service = Object.create(TestSmellsService.prototype) as TestSmellsService;
  service.getTestSmells = getTestSmells;

  return { controller: new CodeDetectorsController(service), getTestSmells };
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
});
