import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  TEST_SMELL_FRAMEWORKS,
  TEST_SMELL_LANGUAGES,
  resolveDetectorId,
  TestSmellsService,
  type AnalyzedTest,
  type TestSmellFramework,
  type TestSmellLanguage,
  type DetectionReport,
} from '@smmachine/core';

const SUPPORTED_DETECTORS = 'test-smells';

@ApiTags('Code Detectors')
@Controller()
export class CodeDetectorsController {
  constructor(private readonly testSmellsService: TestSmellsService) {}

  @Get('/code/detect')
  async detect(
    @Query('detector') detector?: string,
    @Query('language') language?: string,
    @Query('framework') framework?: string
  ): Promise<DetectionReport<AnalyzedTest>> {
    const requestedDetector = detector ?? 'test-smells';
    const detectorId = resolveDetectorId(requestedDetector);

    if (!detectorId) {
      throw new BadRequestException(
        `Unknown detector "${requestedDetector}". Supported: ${SUPPORTED_DETECTORS}.`
      );
    }

    switch (detectorId) {
      case 'code-test-smells':
        return this.testSmellsService.getTestSmells({
          language: this.parseLanguage(language),
          framework: this.parseFramework(framework),
        });
      default:
        throw new BadRequestException(
          `Detector "${requestedDetector}" is not a code detector. Supported: ${SUPPORTED_DETECTORS}.`
        );
    }
  }

  private parseLanguage(value?: string): TestSmellLanguage | undefined {
    if (!value) {
      return undefined;
    }

    const normalized = value.toLowerCase();
    if (!(TEST_SMELL_LANGUAGES as readonly string[]).includes(normalized)) {
      throw new BadRequestException(`language must be one of: ${TEST_SMELL_LANGUAGES.join(', ')}.`);
    }

    return normalized as TestSmellLanguage;
  }

  private parseFramework(value?: string): TestSmellFramework | undefined {
    if (!value) {
      return undefined;
    }

    const normalized = value.toLowerCase();
    if (!(TEST_SMELL_FRAMEWORKS as readonly string[]).includes(normalized)) {
      throw new BadRequestException(
        `framework must be one of: ${TEST_SMELL_FRAMEWORKS.join(', ')}.`
      );
    }

    return normalized as TestSmellFramework;
  }
}
